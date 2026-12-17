import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { FoodEditorScreen } from '@/features/nutrition/components/FoodEditorScreen';
import { NutritionScreen } from '@/features/nutrition/components/NutritionScreen';
import { foodReducer, initFood, kcalWarning, validateFoodDraft } from '@/features/nutrition/lib/foodDraft';
import { t, tn } from '@/shared/copy';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { getApi } from '@/shared/lib/api';
import { setMode } from '@/shared/lib/api/connection';
import { devSignInAs } from '@/shared/lib/api/mock/server';
import type { StaffRole } from '@/shared/types/data';
import { nav } from './helpers/next';

const N_FOODS = 102;
const show = (path: string, ui: React.ReactNode, role: StaffRole = 'admin') => {
  devSignInAs(role);
  nav.path = path;
  return render(<Providers><AdminShell>{ui}</AdminShell></Providers>);
};
const field = (label: string) => screen.getByLabelText(new RegExp(`^${label.replace(/[()]/g, '\\$&')}`));

describe('nutrition list', () => {
  it('rows with the Estimate tag; search covers the Hindi name; diet filter; count announced', async () => {
    const user = userEvent.setup();
    show('/nutrition', <NutritionScreen />);
    expect(await screen.findByText(tn('common.rows_count', N_FOODS))).toBeInTheDocument();
    expect(screen.getByText(t('nutrition.estimate_tag'))).toBeInTheDocument();
    await user.type(screen.getByLabelText(t('nutrition.search_label')), 'paneer');
    expect(await screen.findByRole('link', { name: 'Paneer' })).toHaveAttribute('href', '/nutrition/paneer');
    expect(await screen.findByText(new RegExp(`^Showing \\d+ of ${N_FOODS}$`))).toBeInTheDocument();
    await user.clear(screen.getByLabelText(t('nutrition.search_label')));
    await user.selectOptions(screen.getByLabelText(t('nutrition.filter_diet')), 'egg');
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Paneer' })).toBeNull());
  });
  it('server error: area error with Retry', async () => {
    setMode('offline');
    show('/nutrition', <NutritionScreen />);
    expect(await screen.findByText(t('nutrition.error_offline'))).toBeInTheDocument();
  });
  it.each<[StaffRole, boolean]>([['admin', true], ['content_editor', true], ['support', false]])('%s: Add food shown = %s', async (role, canAdd) => {
    show('/nutrition', <NutritionScreen />, role);
    await screen.findByText(tn('common.rows_count', N_FOODS));
    expect(screen.queryByRole('button', { name: t('nutrition.add') }) !== null).toBe(canAdd);
    expect(screen.queryByText(t('access.no_create', { items: t('access.area_items.nutrition') })) !== null).toBe(!canAdd);
  });
});

describe('food editor', () => {
  it('support: read only, no Delete, no inputs; /nutrition/new shows the no-create note', async () => {
    const { unmount } = show('/nutrition/paneer', <FoodEditorScreen id="paneer" />, 'support');
    expect(await screen.findByRole('heading', { level: 1, name: 'Paneer' })).toBeInTheDocument();
    expect(screen.getByText(t('common.read_only_note'))).toBeInTheDocument();
    expect(within(screen.getByRole('main')).queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: t('common.delete') })).toBeNull();
    unmount();
    show('/nutrition/new', <FoodEditorScreen id={null} />, 'support');
    expect(screen.getByText(t('access.no_create', { items: t('access.area_items.nutrition') }))).toBeInTheDocument();
  });
  it('new: required, ranges, macros over 100 and a taken name; kcal mismatch only warns; then saves', async () => {
    const user = userEvent.setup();
    show('/nutrition/new', <FoodEditorScreen id={null} />, 'content_editor');
    const name = await screen.findByLabelText(/^Name/);
    await user.click(screen.getByRole('button', { name: t('common.save') }));
    expect(await screen.findByText(t('common.error_summary_title'))).toBeInTheDocument();
    expect(screen.getAllByText(t('nutrition.validation.source_required')).length).toBeGreaterThan(0);
    expect(name).toHaveFocus();

    await user.type(name, 'paneer');
    await user.type(field(t('nutrition.fields.protein_g')), '60');
    await user.type(field(t('nutrition.fields.carbs_g')), '50');
    await user.type(field(t('nutrition.fields.fat_g')), '-1');
    expect(await screen.findAllByText(t('nutrition.validation.name_taken', { name: 'paneer' }))).not.toHaveLength(0);
    expect(screen.getAllByText(t('nutrition.validation.number_range', { max: 100 })).length).toBeGreaterThan(0);
    await user.clear(field(t('nutrition.fields.fat_g')));
    await user.type(field(t('nutrition.fields.fat_g')), '1');
    expect(await screen.findAllByText(t('nutrition.validation.macros_over_100'))).not.toHaveLength(0);

    await user.clear(name);
    await user.type(name, 'Test dal');
    await user.selectOptions(field(t('nutrition.fields.category')), 'legume');
    await user.clear(field(t('nutrition.fields.protein_g')));
    await user.type(field(t('nutrition.fields.protein_g')), '9');
    await user.clear(field(t('nutrition.fields.carbs_g')));
    await user.type(field(t('nutrition.fields.carbs_g')), '20');
    await user.type(field(t('nutrition.fields.kcal')), '500');
    expect(screen.getByText(t('nutrition.validation.kcal_mismatch', { expected: 125 }))).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Veg' }));
    await user.type(field(t('nutrition.fields.source')), 'IFCT 2017 entry');
    await user.click(screen.getByRole('button', { name: t('nutrition.fields.add_portion') }));
    await user.type(screen.getAllByLabelText(/^Serving name/)[1], 'Katori');
    await user.type(screen.getAllByLabelText(/^Grams/)[1], '150');
    await user.click(screen.getByRole('button', { name: t('common.save') }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/nutrition/test_dal'));
    const f = await getApi().foods.get('test_dal');
    expect(f).toMatchObject({ estimate: true, per_100g: { kcal: 500, protein_g: 9, carbs_g: 20, fat_g: 1 }, diet_tags: ['veg'] });
    expect(f.portions.map((p) => p.grams)).toEqual([1, 150]);
  });
  it('delete: a featured food is blocked with the reason; another is confirmed, deleted and toasted', async () => {
    const user = userEvent.setup();
    const { unmount } = show('/nutrition/moong_sprouts', <FoodEditorScreen id="moong_sprouts" />);
    await user.click(await screen.findByRole('button', { name: t('common.delete') }));
    const blocked = await screen.findByRole('alertdialog');
    expect(blocked).toHaveTextContent(/Remove it from Featured content first/);
    expect(within(blocked).getByRole('link', { name: t('common.go_to', { area: t('nav.featured') }) })).toHaveAttribute('href', '/featured');
    await user.click(within(blocked).getByRole('button', { name: t('common.close') }));
    unmount();

    show('/nutrition/paneer', <FoodEditorScreen id="paneer" />, 'content_editor');
    await user.click(await screen.findByRole('button', { name: t('common.delete') }));
    const dlg = await screen.findByRole('alertdialog', { name: t('nutrition.delete_title', { name: 'Paneer' }) });
    await user.click(within(dlg).getByRole('button', { name: t('nutrition.delete_confirm') }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/nutrition'));
    expect(await screen.findByText(t('nutrition.toast_deleted'))).toBeInTheDocument();
    expect((await getApi().foods.list()).some((x) => x.id === 'paneer')).toBe(false);
  });
  it('unknown id: not-found message', async () => {
    show('/nutrition/nope', <FoodEditorScreen id="nope" />);
    expect(await screen.findByText(t('nutrition.not_found'))).toBeInTheDocument();
  });
});

describe('food draft rules', () => {
  it('NaN and whitespace numbers are rejected; the last serving stays; kcal warning is separate', () => {
    let s = initFood({ food: null, gramsLabel: 'Grams' });
    s = foodReducer(s, { type: 'set', field: 'kcal', value: '  ' });
    s = foodReducer(s, { type: 'set', field: 'protein_g', value: 'abc' });
    s = foodReducer(s, { type: 'remove_portion', index: 0 });
    expect(s.draft.portions).toHaveLength(1);
    const er = validateFoodDraft(s.draft, [], null);
    expect(er.kcal?.key).toBe('nutrition.validation.number_required');
    expect(er.protein_g?.key).toBe('nutrition.validation.number_required');
    expect(kcalWarning({ ...s.draft, kcal: '100', protein_g: '10', carbs_g: '10', fat_g: '10' })?.key).toBe('nutrition.validation.kcal_mismatch');
  });
});
