import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MuscleEditor } from '@/features/muscles/components/MuscleEditor';
import { MusclesScreen } from '@/features/muscles/components/MusclesScreen';
import { t } from '@/shared/copy';
import { fmtDate } from '@/shared/lib/format';
import { groupTone } from '@/shared/ui/MuscleGroupIcon';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { __setApiForTests, getApi } from '@/shared/lib/api';
import type { StaffRole } from '@/shared/types/data';
import { setMode } from './fake-api/connection';
import { createFakeApi, devSignInAs } from './fake-api/server';
import { EXERCISE_MUSCLES, MUSCLES, TODAY } from './fake-api/data';
import { nav } from './helpers/next';
import { rangeText } from './helpers/pages';
import { pickOption } from './helpers/picker';

/* The 3D preview is a lazy WebGL chunk; here a stub shows what it was asked to highlight. */
vi.mock('@/shared/anatomy/AnatomyPreview', () => ({
  AnatomyPreview: ({ highlight, focus }: { highlight?: { ids: string[]; related?: string[] }; focus?: string }) => (
    <div data-testid="pv" data-selected={(highlight?.ids ?? []).join(',')} data-related={(highlight?.related ?? []).join(',')} data-focus={focus} />
  ),
}));

const N = MUSCLES.length;
const show = (path: string, ui: ReactNode, role: StaffRole = 'admin') => {
  devSignInAs(role);
  nav.path = path;
  return render(<Providers><AdminShell>{ui}</AdminShell></Providers>);
};
const main = () => screen.getByRole('main');
const toasts = () => document.querySelector('.toasts') as HTMLElement;
const loaded = (h1: string) => waitFor(() => { expect(screen.getByRole('heading', { level: 1, name: h1 })).toBeInTheDocument(); expect(document.querySelector('.st-load')).toBeNull(); });

describe('muscles list', () => {
  it('flat table (id order, a Group column) with exercise counts and live mesh IDs; search + empty state', async () => {
    const user = userEvent.setup();
    show('/muscles', <MusclesScreen />);
    expect(await screen.findByText(rangeText(N))).toBeInTheDocument();
    const table = screen.getByRole('table', { name: t('muscles.title') });
    expect(within(table).getAllByRole('columnheader', { name: t('muscles.col_group') })).toHaveLength(1);
    const row = screen.getByRole('link', { name: 'Deltoid (lateral)' }).closest('tr') as HTMLElement;
    expect(row).toHaveTextContent(String(EXERCISE_MUSCLES.filter((m) => m.muscle_id === 'deltoid_lateral').length));
    expect(row).toHaveTextContent('deltoid_lateral__l');
    await user.type(screen.getByLabelText(t('muscles.search_label')), 'zzz');
    expect(await screen.findByText(t('muscles.empty_title'))).toBeInTheDocument();
  });
  it('two tabs: Muscles and Muscle groups; each reads from the server when opened, fresh on every switch', async () => {
    const user = userEvent.setup();
    // count the reads: wrap the fake backend's muscles calls
    const fake = createFakeApi();
    const groups = vi.fn(fake.muscles.groups);
    const list = vi.fn(fake.muscles.list);
    __setApiForTests({ ...fake, muscles: { ...fake.muscles, groups, list } });
    show('/muscles', <MusclesScreen />);
    expect(await screen.findByText(rangeText(N))).toBeInTheDocument();
    const tab = (name: string) => screen.getByRole('tab', { name });
    expect(tab(t('muscles.tab_muscles'))).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('table', { name: t('muscles.groups_label') })).toBeNull();
    const [g0, l0] = [groups.mock.calls.length, list.mock.calls.length];
    await user.click(tab(t('muscles.groups_title')));
    expect(await screen.findByRole('heading', { name: t('muscles.groups_title'), level: 2 })).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: t('muscles.title') })).toBeNull();
    await waitFor(() => expect(groups.mock.calls.length).toBeGreaterThan(g0));
    await user.click(tab(t('muscles.tab_muscles')));
    expect(await screen.findByRole('table', { name: t('muscles.title') })).toBeInTheDocument();
    await waitFor(() => expect(list.mock.calls.length).toBeGreaterThan(l0));
  });
  it('admin creates a group: validation, then the new (empty) group is selected', async () => {
    const user = userEvent.setup();
    show('/muscles', <MusclesScreen />);
    await screen.findByText(rangeText(N));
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
    // the overview re-reads after the change: the new group's card is there, selected like the filter
    const cards = screen.getByRole('region', { name: t('muscles.groups_title') });
    expect(await within(cards).findByRole('button', { name: /^Neck/ })).toHaveAttribute('aria-pressed', 'true');
  });
  it('support: no Create group button, the view-only note', async () => {
    show('/muscles', <MusclesScreen />, 'support');
    await screen.findByText(rangeText(N));
    expect(screen.queryByRole('button', { name: t('muscles.add_group') })).toBeNull();
    expect(main()).toHaveTextContent(t('access.no_create', { items: t('access.area_items.muscles') }));
  });
  it('server error: error state', async () => {
    setMode('offline');
    show('/muscles', <MusclesScreen />);
    expect(await screen.findByText(t('muscles.error_offline'))).toBeInTheDocument();
  });
});

describe('muscle editor', () => {
  it('edit + validate + save; mesh IDs read only with a link to Anatomy', async () => {
    const user = userEvent.setup();
    show('/muscles/deltoid_lateral', <MuscleEditor id="deltoid_lateral" />);
    await loaded(t('muscles.edit_title', { name: 'Deltoid (lateral)' }));
    expect(screen.getByRole('link', { name: t('muscles.fields.mesh_id_link') })).toHaveAttribute('href', '/anatomy?muscle=deltoid_lateral');
    expect(within(main()).getByText('deltoid_lateral__l')).toBeInTheDocument();
    expect(within(main()).queryByRole('checkbox', { name: 'Deltoid (lateral)' })).toBeNull();
    await user.clear(screen.getByLabelText(/^Location/));
    await user.click(screen.getByRole('button', { name: t('common.save_changes') }));
    expect(await screen.findByText(t('muscles.validation.location_required'), { selector: '.field-err span' })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Location/)).toHaveFocus();
    await user.type(screen.getByLabelText(/^Location/), 'Side of the shoulder.');
    await user.click(screen.getByRole('button', { name: t('common.save_changes') }));
    expect(await within(toasts()).findByText(t('muscles.toast_saved'))).toBeInTheDocument();
    expect((await getApi().muscles.get('deltoid_lateral')).location).toBe('Side of the shoulder.');
  });
  it('related muscles: chips with Remove, a server-search picker to add (typed text is never a value)', async () => {
    const user = userEvent.setup();
    show('/muscles/deltoid_lateral', <MuscleEditor id="deltoid_lateral" />);
    await loaded(t('muscles.edit_title', { name: 'Deltoid (lateral)' }));
    const chips = screen.getByRole('list', { name: t('muscles.fields.related') });
    expect(chips).toHaveTextContent('Deltoid (anterior)');
    await user.click(within(chips).getByRole('button', { name: t('muscles.remove_related', { name: 'Deltoid (anterior)' }) }));
    expect(chips).not.toHaveTextContent('Deltoid (anterior)');
    await pickOption(user, screen.getByRole('combobox', { name: t('muscles.add_related') }), 'infraspinatus', 'Infraspinatus');
    expect(chips).toHaveTextContent('Infraspinatus');
    await user.click(screen.getByRole('button', { name: t('common.save_changes') }));
    expect(await within(toasts()).findByText(t('muscles.toast_saved'))).toBeInTheDocument();
    const related = (await getApi().muscles.get('deltoid_lateral')).related;
    expect(related).toContain('infraspinatus');
    expect(related).not.toContain('deltoid_anterior');
  });
  it('header: lead line and when the muscle last changed; a save moves the date', async () => {
    const user = userEvent.setup();
    show('/muscles/deltoid_lateral', <MuscleEditor id="deltoid_lateral" />);
    await loaded(t('muscles.edit_title', { name: 'Deltoid (lateral)' }));
    const header = main().querySelector('.ph') as HTMLElement;
    expect(header).toHaveTextContent(t('muscles.edit_lead'));
    expect(within(header).getByText(t('common.last_updated', { date: fmtDate(TODAY), time: '00:00' }))).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Common name/), ' cap');
    await user.click(screen.getByRole('button', { name: t('common.save_changes') }));
    expect(await within(toasts()).findByText(t('muscles.toast_saved'))).toBeInTheDocument();
    const saved = await getApi().muscles.get('deltoid_lateral');
    expect(saved.updated_at > `${TODAY}T00:00:00+05:30`).toBe(true);
    await waitFor(() => expect(header.querySelector('time')).toHaveAttribute('dateTime', saved.updated_at));
  });
  it('cards: Basic information, Description, Related muscles; the overview has the counts, links and 3D preview', async () => {
    show('/muscles/deltoid_lateral', <MuscleEditor id="deltoid_lateral" />);
    await loaded(t('muscles.edit_title', { name: 'Deltoid (lateral)' }));
    for (const name of [t('muscles.sections.basic'), t('muscles.sections.description'), t('muscles.fields.related')]) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
    }
    const overview = screen.getByRole('region', { name: t('muscles.sections.overview') });
    const exercises = EXERCISE_MUSCLES.filter((m) => m.muscle_id === 'deltoid_lateral').length;
    expect(within(overview).getByRole('row', { name: new RegExp(`^${t('muscles.col_exercises')}`) })).toHaveTextContent(String(exercises));
    expect(within(overview).getByRole('row', { name: new RegExp(`^${t('muscles.col_group')}`) })).toHaveTextContent('Shoulders');
    expect(overview).toHaveTextContent('deltoid_lateral__l');
    expect(within(overview).getByRole('link', { name: t('muscles.open_in_3d') })).toHaveAttribute('href', '/anatomy?muscle=deltoid_lateral');
    const pv = within(overview).getByTestId('pv');
    expect(pv).toHaveAttribute('data-selected', 'deltoid_lateral');
    // the preview frames the muscle with its region, straight on
    expect(pv).toHaveAttribute('data-focus', 'deltoid_lateral');
    expect(pv).toHaveAttribute('data-related', 'deltoid_anterior,deltoid_posterior,trapezius,supraspinatus');
  });
  it('header: the round back button goes to Muscles & groups; no last-updated line when the server sends no date', async () => {
    const user = userEvent.setup();
    nav.push.mockClear();
    const fake = createFakeApi();
    // an older server: the muscle comes without updated_at
    const get: typeof fake.muscles.get = async (id, o) => ({ ...(await fake.muscles.get(id, o)), updated_at: undefined as unknown as string });
    __setApiForTests({ ...fake, muscles: { ...fake.muscles, get } });
    show('/muscles/deltoid_lateral', <MuscleEditor id="deltoid_lateral" />);
    await loaded(t('muscles.edit_title', { name: 'Deltoid (lateral)' }));
    expect(main().querySelector('.ph time')).toBeNull();
    expect(main().querySelector('.ph')).not.toHaveTextContent(t('common.last_updated', { date: '', time: '' }).trim());
    await user.click(screen.getByRole('button', { name: t('muscles.back_to_list') }));
    expect(nav.push).toHaveBeenCalledWith('/muscles');
  });
  it('overview: the group tag has the group tone (as on the group cards)', async () => {
    show('/muscles/deltoid_lateral', <MuscleEditor id="deltoid_lateral" />);
    await loaded(t('muscles.edit_title', { name: 'Deltoid (lateral)' }));
    const overview = screen.getByRole('region', { name: t('muscles.sections.overview') });
    expect(within(overview).getByText('Shoulders').closest('.tag')).toHaveClass('tag-tint', `tone-${groupTone('shoulders')}`);
  });
  it('Cancel goes back to Muscles & groups', async () => {
    const user = userEvent.setup();
    nav.push.mockClear();
    show('/muscles/deltoid_lateral', <MuscleEditor id="deltoid_lateral" />);
    await loaded(t('muscles.edit_title', { name: 'Deltoid (lateral)' }));
    await user.click(screen.getByRole('button', { name: t('common.cancel') }));
    expect(nav.push).toHaveBeenCalledWith('/muscles');
  });
  it('support: read only in the same layout (values and overview; no inputs, no Save)', async () => {
    show('/muscles/deltoid_lateral', <MuscleEditor id="deltoid_lateral" />, 'support');
    await loaded('Deltoid (lateral)');
    expect(main()).toHaveTextContent(t('common.read_only_note'));
    expect(main().querySelector('input, textarea, select')).toBeNull();
    expect(screen.queryByRole('button', { name: t('common.save_changes') })).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: t('muscles.sections.basic') })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: t('muscles.sections.overview') })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: t('muscles.fields.related') })).toHaveTextContent('Deltoid (anterior)');
  });
});
