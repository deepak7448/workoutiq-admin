import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MappingScreen } from '@/features/mapping/components/MappingScreen';
import { addError, muscleOptions, saveErrors } from '@/features/mapping/lib/rules';
import { t } from '@/shared/copy';
import { MUSCLES } from '@/shared/data/content';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { getApi } from '@/shared/lib/api';
import { devSignInAs } from '@/shared/lib/api/mock/server';
import type { StaffRole } from '@/shared/types/data';
import { nav } from './helpers/next';

/* The 3D preview is a lazy WebGL chunk; here a stub shows what it was asked to highlight. */
vi.mock('@/shared/anatomy/AnatomyPreview', () => ({
  AnatomyPreview: ({ highlight }: { highlight?: { ids: string[]; related?: string[] } }) => (
    <div data-testid="pv" data-selected={(highlight?.ids ?? []).join(',')} data-related={(highlight?.related ?? []).join(',')} />
  ),
}));

const show = (path: string, ui: ReactNode, role: StaffRole = 'admin') => {
  devSignInAs(role);
  nav.path = path;
  return render(<Providers><AdminShell>{ui}</AdminShell></Providers>);
};
const toasts = () => document.querySelector('.toasts') as HTMLElement;
const names = new Map(MUSCLES.map((m) => [m.id, m.display_name]));

describe('mapping rules', () => {
  it('primary required, no overlap, only known muscles', () => {
    expect(saveErrors({ primary: [], secondary: [] }, names).primary).toBe(t('mapping.rule_primary_required'));
    expect(saveErrors({ primary: ['deltoid_lateral'], secondary: ['deltoid_lateral'] }, names).secondary).toBe(t('mapping.rule_no_overlap'));
    expect(saveErrors({ primary: ['not_a_muscle'], secondary: [] }, names).primary).toBe(t('mapping.rule_unknown_muscle'));
    expect(addError({ primary: [], secondary: [] }, 'primary', 'not_a_muscle', names)).toBe(t('mapping.rule_unknown_muscle'));
    expect(addError({ primary: ['deltoid_lateral'], secondary: [] }, 'secondary', 'deltoid_lateral', names)).toBe(t('mapping.rule_overlap_named', { name: 'Deltoid (lateral)' }));
  });
  it('pick lists offer muscles from the muscle list only, grouped, without chosen ones', () => {
    const groups = [{ id: 'shoulders', display_name: 'Shoulders', order: 1 }];
    const opts = muscleOptions(MUSCLES, groups, ['deltoid_lateral']);
    expect(opts).toHaveLength(1);
    const ids = opts[0].options.map((o) => o.value);
    expect(ids).not.toContain('deltoid_lateral');
    expect(ids.every((id) => names.has(id))).toBe(true);
  });
});

describe('mapping screen', () => {
  it('no exercise chosen: the picker, an empty line and the preview with nothing highlighted', async () => {
    show('/mapping', <MappingScreen exerciseId={null} />);
    expect(await screen.findByText(t('mapping.choose_exercise_empty'))).toBeInTheDocument();
    expect(screen.getByTestId('pv')).toHaveAttribute('data-selected', '');
    await userEvent.setup().selectOptions(screen.getByLabelText(t('mapping.choose_exercise')), 'flat_bench_press');
    expect(nav.push).toHaveBeenCalledWith('/mapping/flat_bench_press');
  });
  it('edits: no free text; overlap rejected; preview follows; save without primary fails; save works', async () => {
    const user = userEvent.setup();
    show('/mapping/flat_bench_press', <MappingScreen exerciseId="flat_bench_press" />);
    const list = await screen.findByRole('list', { name: t('mapping.primary_label') });
    expect(within(list).getByText('Pectoralis major (sternal head)')).toBeInTheDocument();
    expect(screen.getByRole('main').querySelectorAll('input:not([type="search"]), textarea')).toHaveLength(0);
    expect(screen.getByTestId('pv')).toHaveAttribute('data-selected', 'pectoralis_major_sternal');
    // a muscle can't be primary and secondary
    const addSec = screen.getByLabelText(t('mapping.add_muscle'), { selector: '#map-add-secondary' });
    expect(within(addSec).queryByRole('option', { name: 'Pectoralis major (clavicular head)' })).toBeNull();
    // remove the only primary, then Save -> rule + focus on the primary pick list
    await user.click(screen.getByRole('button', { name: t('mapping.remove_muscle', { name: 'Pectoralis major (sternal head)' }) }));
    await user.click(screen.getByRole('button', { name: t('common.save') }));
    expect(await screen.findByText(t('mapping.rule_primary_required'), { selector: '.field-err span' })).toBeInTheDocument();
    const addPri = screen.getByLabelText(t('mapping.add_muscle'), { selector: '#map-add-primary' });
    expect(addPri).toHaveFocus();
    expect(addPri).toHaveAttribute('aria-invalid', 'true');
    // adding a secondary muscle as primary is rejected
    await user.selectOptions(addPri, 'deltoid_anterior');
    await user.click(screen.getByRole('button', { name: `${t('mapping.add_muscle')}: ${t('mapping.primary_label')}` }));
    expect(await screen.findByText(t('mapping.rule_no_overlap'), { selector: '.field-err span' })).toBeInTheDocument();
    await user.selectOptions(addPri, 'deltoid_lateral');
    await user.click(screen.getByRole('button', { name: `${t('mapping.add_muscle')}: ${t('mapping.primary_label')}` }));
    await waitFor(() => expect(screen.getByTestId('pv')).toHaveAttribute('data-selected', 'deltoid_lateral'));
    await user.click(screen.getByRole('button', { name: t('common.save') }));
    expect(await within(toasts()).findByText(t('mapping.toast_saved'))).toBeInTheDocument();
    expect((await getApi().mapping.get('flat_bench_press')).primary).toEqual(['deltoid_lateral']);
  });
  it('support: read only (no pick lists, no Save)', async () => {
    show('/mapping/flat_bench_press', <MappingScreen exerciseId="flat_bench_press" />, 'support');
    await screen.findByRole('list', { name: t('mapping.primary_label') });
    expect(screen.getByRole('main')).toHaveTextContent(t('common.read_only_note'));
    expect(screen.queryByRole('button', { name: t('common.save') })).toBeNull();
    expect(document.getElementById('map-add-primary')).toBeNull();
  });
});
