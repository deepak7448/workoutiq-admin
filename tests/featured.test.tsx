import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { FeaturedScreen } from '@/features/featured/components/FeaturedScreen';
import { buildIndex, isIsoDay, validateSchedule } from '@/features/featured/lib/featured';
import { t, tn } from '@/shared/copy';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { getApi } from '@/shared/lib/api';
import type { StaffRole } from '@/shared/types/data';
import { setMode } from './fake-api/connection';
import { devSignInAs } from './fake-api/server';
import { nav } from './helpers/next';

const show = (role: StaffRole = 'admin', ui: React.ReactNode = <FeaturedScreen />) => {
  devSignInAs(role);
  nav.path = '/featured';
  return render(<Providers><AdminShell>{ui}</AdminShell></Providers>);
};
const row = (name: string) => screen.getByRole('rowheader', { name }).closest('tr') as HTMLElement;
const setDate = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('featured list', () => {
  it('rows by slot then start, with live / scheduled state', async () => {
    show();
    expect(await screen.findByText(tn('common.rows_count', 4))).toBeInTheDocument();
    expect(within(row('Face pull')).getByText(t('featured.state_live'))).toBeInTheDocument();
    expect(within(row('Face pull')).getByText('1 Dec 2026')).toBeInTheDocument();
    const scheduled = screen.getAllByRole('rowheader').find((h) => within(h.closest('tr') as HTMLElement).queryByText(t('featured.state_scheduled')));
    expect(scheduled).toBeDefined();
    const slots = screen.getAllByRole('row').slice(1).map((r) => r.querySelector('td')?.textContent);
    expect(slots[0]).toBe(t('featured.slot_explore_exercise'));
  });
  it('row actions are icon buttons: Edit then Remove, named and titled from copy, Remove in the danger outline', async () => {
    show();
    await screen.findByText(tn('common.rows_count', 4));
    const buttons = within(row('Face pull')).getAllByRole('button');
    const [edit, remove] = buttons;
    expect(buttons).toHaveLength(2);
    expect(edit).toHaveAccessibleName(t('featured.edit_item', { name: 'Face pull' }));
    expect(edit).toHaveAttribute('title', t('featured.edit_item', { name: 'Face pull' }));
    expect(remove).toHaveAccessibleName(/^Remove Face pull/);
    expect(remove).toHaveAttribute('title', remove.getAttribute('aria-label'));
    for (const b of buttons) {
      expect(b).toHaveClass('icon-btn');
      expect(b.textContent).toBe(''); // icon only: the name comes from aria-label
    }
    expect(edit).not.toHaveClass('danger');
    expect(remove).toHaveClass('danger');
    expect(edit.parentElement).toHaveClass('row-icons');
  });
  it('offline: the error state with Retry', async () => {
    setMode('offline');
    show();
    expect(await screen.findByText(t('common.load_error_offline'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('common.retry') })).toBeInTheDocument();
  });
  it.each<[StaffRole, boolean]>([['admin', true], ['content_editor', true], ['support', false]])('%s: schedule / edit / remove shown = %s', async (role, can) => {
    show(role);
    await screen.findByText(tn('common.rows_count', 4));
    expect(screen.queryByRole('button', { name: t('featured.add') }) !== null).toBe(can);
    expect(screen.queryByText(t('access.no_create', { items: t('access.area_items.featured') })) !== null).toBe(!can);
    expect(within(row('Face pull')).queryByRole('button', { name: t('featured.edit_item', { name: 'Face pull' }) }) !== null).toBe(can);
    expect(within(row('Face pull')).queryByRole('button', { name: /^Remove Face pull/ }) !== null).toBe(can);
  });
});

describe('schedule dialog', () => {
  it('required fields, end before start, overlap; then a free range saves', async () => {
    const user = userEvent.setup();
    show();
    await screen.findByText(tn('common.rows_count', 4));
    await user.click(screen.getByRole('button', { name: t('featured.add') }));
    const dlg = await screen.findByRole('dialog', { name: t('featured.add') });
    expect(within(dlg).getByText(t('common.required_legend'))).toBeInTheDocument();
    expect(within(dlg).getByLabelText(/^Item/)).toBeDisabled();
    await user.click(within(dlg).getByRole('button', { name: t('featured.schedule_confirm') }));
    for (const k of ['slot_required', 'item_required', 'start_required', 'end_required'] as const) {
      expect(within(dlg).getByText(t(`featured.validation.${k}`))).toBeInTheDocument();
    }
    expect(within(dlg).getByLabelText(/^Where/)).toHaveFocus();

    await user.selectOptions(within(dlg).getByLabelText(/^Where/), 'home_program');
    await user.selectOptions(within(dlg).getByLabelText(/^Item/), 'full_body_3day');
    setDate(/^Start date/, '2026-12-10');
    setDate(/^End date/, '2026-12-09');
    expect(within(dlg).getByText('10 Dec 2026')).toBeInTheDocument();
    await user.click(within(dlg).getByRole('button', { name: t('featured.schedule_confirm') }));
    expect(within(dlg).getByText(t('featured.validation.end_before_start'))).toBeInTheDocument();
    setDate(/^End date/, '2026-12-12');
    await user.click(within(dlg).getByRole('button', { name: t('featured.schedule_confirm') }));
    expect(within(dlg).getByText(/Choose dates that don't overlap/)).toBeInTheDocument();

    setDate(/^Start date/, '2027-01-04');
    setDate(/^End date/, '2027-01-10');
    await user.click(within(dlg).getByRole('button', { name: t('featured.schedule_confirm') }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByText(t('featured.toast_saved'))).toBeInTheDocument();
    expect(await screen.findByText(tn('common.rows_count', 5))).toBeInTheDocument();
  });
  it('a draft item is refused', async () => {
    devSignInAs('admin');
    await getApi().programs.create({
      name: 'Draft plan', category_id: 'full_body', level: 'beginner', weeks: null, days_per_week: 1, access: 'free', description: '',
      schedule: [{ day: 'mon', routine_id: 'r1' }, ...(['tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const).map((day) => ({ day, routine_id: null }))],
      routines: [{ id: 'r1', name: 'A', focus: '', estimated_minutes: 0, exercises: [{ exercise_id: 'flat_bench_press', sets: 3, reps: '8', rest_s: 90, notes: null }] }],
    });
    const user = userEvent.setup();
    show();
    await screen.findByText(tn('common.rows_count', 4));
    await user.click(screen.getByRole('button', { name: t('featured.add') }));
    const dlg = await screen.findByRole('dialog');
    await user.selectOptions(within(dlg).getByLabelText(/^Where/), 'home_program');
    expect(within(dlg).getByRole('option', { name: `Draft plan (${t('common.draft_tag')})` })).toBeInTheDocument();
    await user.selectOptions(within(dlg).getByLabelText(/^Item/), 'draft_plan');
    setDate(/^Start date/, '2027-02-01');
    setDate(/^End date/, '2027-02-02');
    await user.click(within(dlg).getByRole('button', { name: t('featured.schedule_confirm') }));
    expect(within(dlg).getByText(t('featured.validation.item_draft', { name: 'Draft plan' }))).toBeInTheDocument();
  });
  it('edit keeps its own dates free and saves', async () => {
    const user = userEvent.setup();
    show('content_editor');
    await screen.findByText(tn('common.rows_count', 4));
    await user.click(within(row('Face pull')).getByRole('button', { name: t('featured.edit_item', { name: 'Face pull' }) }));
    const dlg = await screen.findByRole('dialog', { name: t('featured.edit_item', { name: 'Face pull' }) });
    setDate(/^End date/, '2026-12-20');
    await user.click(within(dlg).getByRole('button', { name: t('common.save') }));
    expect(await screen.findByText(t('featured.toast_saved'))).toBeInTheDocument();
    expect((await getApi().featured.all()).find((f) => f.id === 'f_003')?.end).toBe('2026-12-20');
  });
});

describe('remove with Undo', () => {
  const removeFacePull = async (user: ReturnType<typeof userEvent.setup>) => {
    await screen.findByText(tn('common.rows_count', 4));
    await user.click(within(row('Face pull')).getByRole('button', { name: /^Remove Face pull/ }));
    const dlg = await screen.findByRole('alertdialog', { name: t('featured.remove_title', { name: 'Face pull', slot: t('featured.slot_explore_exercise') }) });
    await user.click(within(dlg).getByRole('button', { name: t('featured.remove_confirm') }));
    expect(await screen.findByText(t('featured.toast_removed'))).toBeInTheDocument();
    await screen.findByText(tn('common.rows_count', 3));
  };
  it('Undo puts the entry back and says so', async () => {
    const user = userEvent.setup();
    show();
    await removeFacePull(user);
    await user.click(screen.getByRole('button', { name: t('toast.undo') }));
    expect(await screen.findByText(t('toast.featured_restored', { name: 'Face pull' }))).toBeInTheDocument();
    expect(await screen.findByText(tn('common.rows_count', 4))).toBeInTheDocument();
  });
  it('Undo after the dates were taken: a warning, nothing restored', async () => {
    const user = userEvent.setup();
    show();
    await removeFacePull(user);
    await getApi().featured.create({ slot: 'explore_exercise', item_id: 'flat_bench_press', start: '2026-12-05', end: '2026-12-06' });
    await user.click(screen.getByRole('button', { name: t('toast.undo') }));
    expect(await screen.findByText(t('toast.undo_clash', { name: 'Flat bench press' }))).toBeInTheDocument();
    expect((await getApi().featured.all()).some((f) => f.id === 'f_003')).toBe(false);
  });
  it('leaving the screen drops the Undo; the message stays', async () => {
    const user = userEvent.setup();
    const { rerender } = show();
    await removeFacePull(user);
    expect(screen.getByRole('button', { name: t('toast.undo') })).toBeInTheDocument();
    rerender(<Providers><AdminShell><h1>Elsewhere</h1></AdminShell></Providers>);
    await waitFor(() => expect(screen.queryByRole('button', { name: t('toast.undo') })).toBeNull());
    expect(screen.getByText(t('featured.toast_removed'))).toBeInTheDocument();
  });
  it('schedule rules: real calendar dates only (pure)', async () => {
    expect(isIsoDay('2026-02-30')).toBe(false);
    expect(isIsoDay('2026-02-28')).toBe(true);
    const index = buildIndex({ programs: [], exercises: [{ id: 'x', name: 'X', draft: false }], foods: [] });
    const er = validateSchedule({ slot: 'explore_exercise', item_id: 'x', start: 'garbage', end: '2026-01-01' }, [{ id: 'explore_exercise', source: 'exercises' }], index, []);
    expect(Object.keys(er)).toEqual(['start']);
  });
});
