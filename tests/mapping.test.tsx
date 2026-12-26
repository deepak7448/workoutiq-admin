import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MappingScreen } from '@/features/mapping/components/MappingScreen';
import { addError, saveErrors } from '@/features/mapping/lib/rules';
import { t } from '@/shared/copy';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { getApi } from '@/shared/lib/api';
import type { StaffRole } from '@/shared/types/data';
import { devSignInAs } from './fake-api/server';
import { nav } from './helpers/next';
import { pickOption } from './helpers/picker';

/* The 3D preview is a lazy WebGL chunk; here a stub shows what it was asked to highlight. */
vi.mock('@/shared/anatomy/AnatomyPreview', () => ({
  AnatomyPreview: ({ highlight, fullscreen }: { highlight?: { ids: string[]; related?: string[] }; fullscreen?: boolean }) => (
    <div data-testid="pv" data-selected={(highlight?.ids ?? []).join(',')} data-related={(highlight?.related ?? []).join(',')} data-fullscreen={String(!!fullscreen)} />
  ),
}));

const show = (path: string, ui: ReactNode, role: StaffRole = 'admin') => {
  devSignInAs(role);
  nav.path = path;
  return render(<Providers><AdminShell>{ui}</AdminShell></Providers>);
};
const toasts = () => document.querySelector('.toasts') as HTMLElement;
const steps = () => within(screen.getByRole('list', { name: t('mapping.steps_label') })).getAllByRole('listitem');

describe('mapping rules', () => {
  it('primary required, no overlap, only muscles of the 3D body manifest', () => {
    expect(saveErrors({ primary: [], secondary: [] }).primary).toBe(t('mapping.rule_primary_required'));
    expect(saveErrors({ primary: ['deltoid_lateral'], secondary: ['deltoid_lateral'] }).secondary).toBe(t('mapping.rule_no_overlap'));
    expect(saveErrors({ primary: ['not_a_muscle'], secondary: [] }).primary).toBe(t('mapping.rule_unknown_muscle'));
    expect(addError({ primary: [], secondary: [] }, 'primary', 'not_a_muscle')).toBe(t('mapping.rule_unknown_muscle'));
    expect(addError({ primary: ['deltoid_lateral'], secondary: [] }, 'secondary', 'deltoid_lateral')).toBe(t('mapping.rule_overlap_named', { name: 'Deltoid (lateral)' }));
  });
});

describe('mapping screen', () => {
  it('no exercise chosen: step 1 current, the picker, the dashed empty area and the preview with nothing highlighted', async () => {
    show('/mapping', <MappingScreen exerciseId={null} />);
    expect(screen.getByRole('main')).toHaveTextContent(t('mapping.lead'));
    const empty = (await screen.findByText(t('mapping.empty_title'))).closest('.empty') as HTMLElement;
    expect(empty.closest('.map-empty')).not.toBeNull();
    expect(empty).toHaveTextContent(t('mapping.empty_body'));
    expect(empty.querySelector('.ico-tile.tone-accent')).not.toBeNull();
    const [choose, map] = steps();
    expect(choose).toHaveAttribute('aria-current', 'step');
    expect(choose).toHaveTextContent(t('mapping.choose_exercise'));
    expect(map).not.toHaveAttribute('aria-current');
    expect(screen.getByTestId('pv')).toHaveAttribute('data-selected', '');
    expect(screen.getByTestId('pv')).toHaveAttribute('data-fullscreen', 'true');
    await pickOption(userEvent.setup(), screen.getByRole('combobox', { name: t('mapping.choose_exercise') }), 'bench', 'Flat bench press');
    expect(nav.push).toHaveBeenCalledWith('/mapping/flat_bench_press');
  });
  it('edits: no free text; overlap rejected; preview follows; save without primary fails; save works', async () => {
    const user = userEvent.setup();
    show('/mapping/flat_bench_press', <MappingScreen exerciseId="flat_bench_press" />);
    const list = await screen.findByRole('list', { name: t('mapping.primary_label') });
    expect(within(list).getByText('Pectoralis major (sternocostal part)')).toBeInTheDocument();
    // the only inputs are search pickers: nothing typed is ever a value
    expect(screen.getByRole('main').querySelectorAll('input:not([role="combobox"]), textarea')).toHaveLength(0);
    expect(screen.getByTestId('pv')).toHaveAttribute('data-selected', 'pectoralis_major_sternal');
    // remove the only primary, then Save -> rule + focus on the primary pick list
    await user.click(screen.getByRole('button', { name: t('mapping.remove_muscle', { name: 'Pectoralis major (sternocostal part)' }) }));
    await user.click(screen.getByRole('button', { name: t('common.save') }));
    expect(await screen.findByText(t('mapping.rule_primary_required'), { selector: '.field-err span' })).toBeInTheDocument();
    const addPri = screen.getByRole('combobox', { name: `${t('mapping.add_muscle')}: ${t('mapping.primary_label')}` });
    expect(addPri).toHaveFocus();
    expect(addPri).toHaveAttribute('aria-invalid', 'true');
    // adding a secondary muscle as primary is rejected
    await pickOption(user, addPri, 'anterior', 'Deltoid (anterior)');
    expect(await screen.findByText(t('mapping.rule_no_overlap'), { selector: '.field-err span' })).toBeInTheDocument();
    await pickOption(user, addPri, 'lateral', 'Deltoid (lateral)');
    await waitFor(() => expect(screen.getByTestId('pv')).toHaveAttribute('data-selected', 'deltoid_lateral'));
    await user.click(screen.getByRole('button', { name: t('common.save') }));
    expect(await within(toasts()).findByText(t('mapping.toast_saved'))).toBeInTheDocument();
    expect((await getApi().mapping.get('flat_bench_press')).primary).toEqual(['deltoid_lateral']);
  });
  it('exercise chosen: step 2 current, step 1 done; the preview is the 3D body only', async () => {
    show('/mapping/flat_bench_press', <MappingScreen exerciseId="flat_bench_press" />);
    await screen.findByRole('list', { name: t('mapping.primary_label') });
    const [choose, map] = steps();
    expect(map).toHaveAttribute('aria-current', 'step');
    expect(choose).not.toHaveAttribute('aria-current');
    expect(choose).toHaveTextContent(t('mapping.step_done_sr'));
    expect(screen.getByRole('combobox', { name: t('mapping.choose_exercise') })).toHaveValue('Flat bench press');
    // the preview is the 3D body only (no Muscles List tab: user 2026-12-26)
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.getByTestId('pv')).toBeVisible();
  });
  it('support: read only (no pick lists, no Save)', async () => {
    show('/mapping/flat_bench_press', <MappingScreen exerciseId="flat_bench_press" />, 'support');
    await screen.findByRole('list', { name: t('mapping.primary_label') });
    expect(screen.getByRole('main')).toHaveTextContent(t('common.read_only_note'));
    expect(screen.queryByRole('button', { name: t('common.save') })).toBeNull();
    expect(document.getElementById('map-add-primary')).toBeNull();
  });
});
