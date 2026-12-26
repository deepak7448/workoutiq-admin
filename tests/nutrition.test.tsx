import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { FoodEditorScreen } from '@/features/nutrition/components/FoodEditorScreen';
import { NutritionScreen } from '@/features/nutrition/components/NutritionScreen';
import { foodReducer, initFood, kcalWarning, validateFoodDraft } from '@/features/nutrition/lib/foodDraft';
import { t } from '@/shared/copy';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { getApi } from '@/shared/lib/api';
import type { StaffRole } from '@/shared/types/data';
import { CATEGORY_LOOK, DIET_LOOK, DIET_TAGS, dietLabel } from '@/features/nutrition/lib/foodLook';
import { human } from '@/shared/lib/format';
import { readJson, STORAGE_KEYS } from '@/shared/storage';
import { setMode } from './fake-api/connection';
import { devSignInAs } from './fake-api/server';
import { nav } from './helpers/next';
import { rangeText } from './helpers/pages';
import { choose } from './helpers/choose';
import { db } from './helpers/people';

const N_FOODS = 102;
const show = (path: string, ui: React.ReactNode, role: StaffRole = 'admin') => {
  devSignInAs(role);
  nav.path = path;
  return render(<Providers><AdminShell>{ui}</AdminShell></Providers>);
};
const field = (label: string) => screen.getByLabelText(new RegExp(`^${label.replace(/[()]/g, '\\$&')}`));

describe('nutrition list', () => {
  it('rows with the Estimate tag; search by name; diet filter; count announced', async () => {
    const user = userEvent.setup();
    show('/nutrition', <NutritionScreen />);
    expect(await screen.findByText(rangeText(N_FOODS))).toBeInTheDocument();
    expect(screen.getByText(t('nutrition.estimate_tag'))).toBeInTheDocument();
    await user.type(screen.getByLabelText(t('nutrition.search_label')), 'paneer');
    await waitFor(() => expect(screen.getByText(new RegExp(`^1–\\d+ of \\d+$`))).not.toHaveTextContent(`of ${N_FOODS}`));
    expect(screen.getByRole('link', { name: 'Paneer' })).toHaveAttribute('href', '/nutrition/paneer');
    await user.clear(screen.getByLabelText(t('nutrition.search_label')));
    await choose(user, screen.getByRole('combobox', { name: t('nutrition.filter_diet') }), 'Egg');
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Paneer' })).toBeNull());
  });
  it('server error: area error with Retry', async () => {
    setMode('offline');
    show('/nutrition', <NutritionScreen />);
    expect(await screen.findByText(t('nutrition.error_offline'))).toBeInTheDocument();
  });
  it.each<[StaffRole, boolean]>([['admin', true], ['content_editor', true], ['support', false]])('%s: Add food shown = %s', async (role, canAdd) => {
    show('/nutrition', <NutritionScreen />, role);
    await screen.findByText(rangeText(N_FOODS));
    expect(screen.queryByRole('button', { name: t('nutrition.add') }) !== null).toBe(canAdd);
    expect(screen.queryByText(t('access.no_create', { items: t('access.area_items.nutrition') })) !== null).toBe(!canAdd);
  });
});

/** The first food on page 1 (sorted by name). */
const firstFood = () => [...db().foods].sort((a, b) => a.display_name.localeCompare(b.display_name))[0];

describe('nutrition list: the mockup look (2026-12-26)', () => {
  it('five tiles with the server\'s real counts (total and per diet tag), label above the number', async () => {
    show('/nutrition', <NutritionScreen />);
    await screen.findByText(rangeText(N_FOODS));
    const foods = db().foods;
    const expected: [string, number][] = [
      [t('nutrition.tile_total'), foods.length],
      ...DIET_TAGS.map((tag): [string, number] => [t(`nutrition.tile_${tag}`), foods.filter((f) => f.diet_tags.includes(tag)).length]),
    ];
    for (const [label, n] of expected) {
      const tile = await screen.findByText(label, { selector: '.tile-text > span' });
      await waitFor(() => expect(tile.closest('.tile')).toHaveTextContent(`${label}${n}`));
    }
  });
  it('every food category in fitzone-design/data has its own icon and tone', () => {
    const data = JSON.parse(readFileSync(join(__dirname, '..', '..', 'fitzone-design', 'data', 'foods.json'), 'utf8')) as { foods: { category: string }[] };
    const categories = [...new Set(data.foods.map((f) => f.category))];
    expect(categories.filter((c) => !CATEGORY_LOOK[c])).toEqual([]);
    for (const c of categories) expect(CATEGORY_LOOK[c].tone).not.toBe('neutral');
  });
  it('rows show the category chip and the diet chips as icon + text in their tone', async () => {
    show('/nutrition', <NutritionScreen />);
    const food = firstFood();
    const row = (await screen.findByRole('link', { name: food.display_name })).closest('tr')!;
    const cat = within(row).getByText(human(food.category)).closest('.tag')!;
    expect(cat).toHaveClass(`tone-${CATEGORY_LOOK[food.category].tone}`);
    expect(cat.querySelector('svg')).not.toBeNull();
    for (const tag of food.diet_tags) {
      const chip = within(row).getByText(dietLabel(tag)).closest('.tag')!;
      expect(chip).toHaveClass(`tone-${DIET_LOOK[tag].tone}`);
      expect(chip.querySelector('svg')).not.toBeNull();
    }
  });
  it('row ⋮ menu: Edit opens the food; Delete asks first, then deletes', async () => {
    const user = userEvent.setup();
    show('/nutrition', <NutritionScreen />);
    await screen.findByText(rangeText(N_FOODS));
    const food = firstFood();
    const menu = () => screen.getByRole('button', { name: t('nutrition.more_actions', { name: food.display_name }) });
    await user.click(menu());
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual([t('common.edit'), t('common.delete')]);
    await user.click(screen.getByRole('menuitem', { name: t('common.edit') }));
    expect(nav.push).toHaveBeenCalledWith(`/nutrition/${food.id}`);
    await user.click(menu());
    await user.click(screen.getByRole('menuitem', { name: t('common.delete') }));
    const dlg = screen.getByRole('alertdialog', { name: t('nutrition.delete_title', { name: food.display_name }) });
    await user.click(within(dlg).getByRole('button', { name: t('nutrition.delete_confirm') }));
    expect(await screen.findByText(t('nutrition.toast_deleted'))).toBeInTheDocument();
    expect(db().foods.some((f) => f.id === food.id)).toBe(false);
  });
  it('row ⋮ menu: deleting a featured food is refused with the reason', async () => {
    const user = userEvent.setup();
    show('/nutrition', <NutritionScreen />);
    await screen.findByText(rangeText(N_FOODS));
    // the food featured last (live or scheduled, so the server refuses its delete)
    const fe = db().featured.filter((i) => i.slot === 'nutrition_food').sort((x, y) => y.end.localeCompare(x.end))[0];
    const food = db().foods.find((f) => f.id === fe.item_id)!;
    await user.type(screen.getByLabelText(t('nutrition.search_label')), food.display_name);
    await user.click(await screen.findByRole('button', { name: t('nutrition.more_actions', { name: food.display_name }) }));
    await user.click(screen.getByRole('menuitem', { name: t('common.delete') }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: t('nutrition.delete_confirm') }));
    expect(await screen.findByText(new RegExp(`^Couldn't delete ${food.display_name}\\.`))).toBeInTheDocument();
    expect(db().foods.some((f) => f.id === food.id)).toBe(true);
  });
  it('support: no ⋮ menu and no Actions column', async () => {
    show('/nutrition', <NutritionScreen />, 'support');
    await screen.findByText(rangeText(N_FOODS));
    expect(screen.queryByRole('columnheader', { name: t('common.col_actions') })).toBeNull();
    expect(screen.queryByRole('button', { name: t('nutrition.more_actions', { name: 'Paneer' }) })).toBeNull();
  });
  it('grid view: cards with name, category, values and diet chips; the choice is remembered', async () => {
    const user = userEvent.setup();
    show('/nutrition', <NutritionScreen />);
    await screen.findByText(rangeText(N_FOODS));
    await user.click(screen.getByRole('button', { name: t('nutrition.view_grid') }));
    const grid = screen.getByRole('list', { name: t('nutrition.title') });
    expect(within(grid).getByRole('link', { name: firstFood().display_name })).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: t('nutrition.title') })).toBeNull();
    expect(readJson(STORAGE_KEYS.nutritionView)).toBe('grid');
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
  it('new: required, ranges, macros over 100; kcal mismatch only warns; a taken name is refused by the server; then saves', async () => {
    const user = userEvent.setup();
    show('/nutrition/new', <FoodEditorScreen id={null} />, 'content_editor');
    const name = await screen.findByLabelText(/^Name/);
    await user.click(screen.getByRole('button', { name: t('common.save') }));
    expect(await screen.findByText(t('common.error_summary_title'))).toBeInTheDocument();
    expect(screen.getAllByText(t('nutrition.validation.source_required')).length).toBeGreaterThan(0);
    expect(name).toHaveFocus();

    await user.type(name, 'paneer');
    await user.type(field(t('nutrition.macro_labels.protein_g')), '60');
    await user.type(field(t('nutrition.macro_labels.carbs_g')), '50');
    await user.type(field(t('nutrition.macro_labels.fat_g')), '-1');
    expect((await screen.findAllByText(t('nutrition.validation.number_range', { max: 100 }))).length).toBeGreaterThan(0);
    await user.clear(field(t('nutrition.macro_labels.fat_g')));
    await user.type(field(t('nutrition.macro_labels.fat_g')), '1');
    expect(await screen.findAllByText(t('nutrition.validation.macros_over_100'))).not.toHaveLength(0);

    await choose(user, field(t('nutrition.fields.category')), 'Legume');
    await user.clear(field(t('nutrition.macro_labels.protein_g')));
    await user.type(field(t('nutrition.macro_labels.protein_g')), '9');
    await user.clear(field(t('nutrition.macro_labels.carbs_g')));
    await user.type(field(t('nutrition.macro_labels.carbs_g')), '20');
    await user.type(field(t('nutrition.macro_labels.kcal')), '500');
    expect(screen.getByText(t('nutrition.validation.kcal_mismatch', { expected: 125 }))).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Veg' }));
    await user.type(screen.getByRole('textbox', { name: new RegExp(`^${t('nutrition.fields.source')}`) }), 'IFCT 2017 entry');
    await user.click(screen.getByRole('button', { name: t('nutrition.fields.add_portion') }));
    await user.type(screen.getAllByLabelText(/^Serving name/)[1], 'Katori');
    await user.type(screen.getAllByLabelText(/^Grams/)[1], '150');
    // a taken name is the server's answer (422 already_used), shown under the name
    await user.click(screen.getByRole('button', { name: t('common.save') }));
    expect(await screen.findByText(t('errors.already_used'), { selector: '.field-err span' })).toBeInTheDocument();
    await user.clear(name);
    await user.type(name, 'Test dal');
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
    expect((await getApi().foods.list({ q: 'paneer' })).items.some((x) => x.id === 'paneer')).toBe(false);
  });
  it('layout (mockup 2026-12-26): the preview has no picture and updates live; the summary shows "—" until a value is typed', async () => {
    const user = userEvent.setup();
    show('/nutrition/new', <FoodEditorScreen id={null} />, 'content_editor');
    const name = await screen.findByLabelText(/^Name/);
    const preview = screen.getByRole('complementary', { name: t('nutrition.sections.preview') });
    expect(preview.querySelector('img, picture')).toBeNull();
    expect(within(preview).getByText(t('nutrition.preview_name_empty'))).toBeInTheDocument();
    const summaryRow = (k: string) => within(preview).getByText(t(`nutrition.summary.${k}` as 'nutrition.summary.kcal')).closest('div')!;
    expect(summaryRow('protein_g')).toHaveTextContent('—');
    await user.type(name, 'Test sprouts');
    expect(within(preview).getByText('Test sprouts')).toBeInTheDocument();
    await user.type(field(t('nutrition.macro_labels.protein_g')), '7.5');
    expect(summaryRow('protein_g')).toHaveTextContent(t('nutrition.summary.g_value', { n: '7.5' }));
    await user.type(field(t('nutrition.macro_labels.kcal')), '30');
    expect(summaryRow('kcal')).toHaveTextContent(t('nutrition.summary.kcal_value', { n: '30' }));
    await user.click(screen.getByRole('checkbox', { name: 'Vegan' }));
    expect(within(preview).getByText(t('nutrition.diet.vegan')).closest('.tag')).toHaveClass(`tone-${DIET_LOOK.vegan.tone}`);
  });
  it('the category button shows the chosen category\'s icon in its tone; each option has its icon', async () => {
    const user = userEvent.setup();
    show('/nutrition/paneer', <FoodEditorScreen id="paneer" />);
    const category = await screen.findByRole('combobox', { name: /^Category/ });
    const paneer = db().foods.find((f) => f.id === 'paneer')!;
    expect(category.querySelector(`.selm-ico.tone-${CATEGORY_LOOK[paneer.category].tone} svg`)).not.toBeNull();
    await user.click(category);
    for (const option of screen.getAllByRole('option')) expect(option.querySelector('.selm-ico svg')).not.toBeNull();
  });
  it('energy that doesn\'t match the macros shows the warning banner (icon + text), tied to the Energy field; Save still works', async () => {
    const user = userEvent.setup();
    show('/nutrition/paneer', <FoodEditorScreen id="paneer" />);
    const kcal = await screen.findByLabelText(new RegExp(`^${t('nutrition.macro_labels.kcal').replace(/[()]/g, '\\$&')}`));
    expect(document.querySelector('.warn-banner')).toBeNull();
    await user.clear(kcal);
    await user.type(kcal, '900');
    const banner = document.querySelector('.warn-banner')!;
    expect(banner).toHaveTextContent(/kcal/);
    expect(banner.querySelector('svg')).not.toBeNull();
    expect(kcal.getAttribute('aria-describedby')).toContain(banner.id);
    await user.click(screen.getByRole('button', { name: t('common.save_changes') }));
    expect(await screen.findByText(t('nutrition.toast_saved'))).toBeInTheDocument();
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
    const er = validateFoodDraft(s.draft);
    expect(er.kcal?.key).toBe('nutrition.validation.number_required');
    expect(er.protein_g?.key).toBe('nutrition.validation.number_required');
    expect(kcalWarning({ ...s.draft, kcal: '100', protein_g: '10', carbs_g: '10', fat_g: '10' })?.key).toBe('nutrition.validation.kcal_mismatch');
  });
});
