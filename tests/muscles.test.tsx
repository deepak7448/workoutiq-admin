import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { MuscleEditor } from '@/features/muscles/components/MuscleEditor';
import { MusclesScreen } from '@/features/muscles/components/MusclesScreen';
import { groupMuscles } from '@/features/muscles/lib/group';
import { t, tn } from '@/shared/copy';
import { EXERCISE_MUSCLES } from '@/shared/data';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { getApi } from '@/shared/lib/api';
import { setMode } from '@/shared/lib/api/connection';
import { devSignInAs } from '@/shared/lib/api/mock/server';
import type { StaffRole } from '@/shared/types/data';
import { nav } from './helpers/next';

const N = 44;
const show = (path: string, ui: ReactNode, role: StaffRole = 'admin') => {
  devSignInAs(role);
  nav.path = path;
  return render(<Providers><AdminShell>{ui}</AdminShell></Providers>);
};
const main = () => screen.getByRole('main');
const toasts = () => document.querySelector('.toasts') as HTMLElement;
const loaded = (h1: string) => waitFor(() => { expect(screen.getByRole('heading', { level: 1, name: h1 })).toBeInTheDocument(); expect(document.querySelector('.st-load')).toBeNull(); });

describe('muscles list', () => {
  it('grouped table with exercise counts and live mesh IDs; search + empty state', async () => {
    const user = userEvent.setup();
    show('/muscles', <MusclesScreen />);
    expect(await screen.findByText(tn('common.rows_count', N))).toBeInTheDocument();
    const table = screen.getByRole('table', { name: t('muscles.title') });
    expect(within(table).getAllByRole('rowheader', { name: 'Chest' })).toHaveLength(1);
    const row = screen.getByRole('link', { name: 'Deltoid (lateral)' }).closest('tr') as HTMLElement;
    expect(row).toHaveTextContent(String(EXERCISE_MUSCLES.filter((m) => m.muscle_id === 'deltoid_lateral').length));
    expect(row).toHaveTextContent('deltoid_lateral__l');
    await user.type(screen.getByLabelText(t('muscles.search_label')), 'zzz');
    expect(await screen.findByText(t('muscles.empty_title'))).toBeInTheDocument();
  });
  it('admin creates a group: validation, then the new (empty) group is selected', async () => {
    const user = userEvent.setup();
    show('/muscles', <MusclesScreen />);
    await screen.findByText(tn('common.rows_count', N));
    await user.click(screen.getByRole('button', { name: t('muscles.add_group') }));
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByLabelText(t('muscles.group_order'))).toHaveValue(10);
    await user.click(within(dlg).getByRole('button', { name: t('muscles.group_create') }));
    expect(await within(dlg).findByText(t('muscles.group_validation_name_required'))).toBeInTheDocument();
    await user.type(within(dlg).getByLabelText(/^Group name/), 'chest');
    await user.click(within(dlg).getByRole('button', { name: t('muscles.group_create') }));
    expect(await within(dlg).findByText(t('muscles.group_validation_name_taken', { name: 'chest' }))).toBeInTheDocument();
    await user.clear(within(dlg).getByLabelText(/^Group name/));
    await user.type(within(dlg).getByLabelText(/^Group name/), 'Neck');
    await user.click(within(dlg).getByRole('button', { name: t('muscles.group_create') }));
    expect(await within(toasts()).findByText(t('muscles.toast_group_created'))).toBeInTheDocument();
    expect(await screen.findByText(t('muscles.group_empty'))).toBeInTheDocument();
    expect((await getApi().muscles.groups()).some((g) => g.display_name === 'Neck')).toBe(true);
  });
  it('support: no Create group button, the view-only note', async () => {
    show('/muscles', <MusclesScreen />, 'support');
    await screen.findByText(tn('common.rows_count', N));
    expect(screen.queryByRole('button', { name: t('muscles.add_group') })).toBeNull();
    expect(main()).toHaveTextContent(t('access.no_create', { items: t('access.area_items.muscles') }));
  });
  it('server error: error state', async () => {
    setMode('offline');
    show('/muscles', <MusclesScreen />);
    expect(await screen.findByText(t('muscles.error_offline'))).toBeInTheDocument();
  });
  it('groupMuscles keeps group order and skips empty groups', () => {
    const g = [{ id: 'b', display_name: 'B', order: 2 }, { id: 'a', display_name: 'A', order: 1 }, { id: 'c', display_name: 'C', order: 3 }];
    const m = (id: string, group: string) => ({ id, group }) as Parameters<typeof groupMuscles>[0][number];
    expect(groupMuscles([m('x', 'a'), m('y', 'b'), m('z', 'a')], g).map((s) => [s.group.id, s.muscles.map((x) => x.id)])).toEqual([['b', ['y']], ['a', ['x', 'z']]]);
  });
});

describe('muscle editor', () => {
  it('edit + validate + save; mesh IDs read only with a link to Anatomy', async () => {
    const user = userEvent.setup();
    show('/muscles/deltoid_lateral', <MuscleEditor id="deltoid_lateral" />);
    await loaded(t('muscles.edit_title', { name: 'Deltoid (lateral)' }));
    expect(screen.getByRole('link', { name: t('muscles.fields.mesh_id_link') })).toHaveAttribute('href', '/anatomy/mesh-mapping?muscle=deltoid_lateral');
    expect(within(main()).getByText('deltoid_lateral__l')).toBeInTheDocument();
    expect(within(main()).queryByRole('checkbox', { name: 'Deltoid (lateral)' })).toBeNull();
    await user.clear(screen.getByLabelText(/^Location/));
    await user.click(screen.getByRole('button', { name: t('common.save') }));
    expect(await screen.findByText(t('muscles.validation.location_required'), { selector: '.field-err span' })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Location/)).toHaveFocus();
    await user.type(screen.getByLabelText(/^Location/), 'Side of the shoulder.');
    await user.click(screen.getByRole('button', { name: t('common.save') }));
    expect(await within(toasts()).findByText(t('muscles.toast_saved'))).toBeInTheDocument();
    expect((await getApi().muscles.get('deltoid_lateral')).location).toBe('Side of the shoulder.');
  });
  it('support: read only (no inputs, no Save)', async () => {
    show('/muscles/deltoid_lateral', <MuscleEditor id="deltoid_lateral" />, 'support');
    await loaded('Deltoid (lateral)');
    expect(main()).toHaveTextContent(t('common.read_only_note'));
    expect(main().querySelector('input, textarea, select')).toBeNull();
    expect(screen.queryByRole('button', { name: t('common.save') })).toBeNull();
  });
});
