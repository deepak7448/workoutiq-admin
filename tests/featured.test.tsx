import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { FeaturedScreen } from '@/features/featured/components/FeaturedScreen';
import { isIsoDay, validateSchedule } from '@/features/featured/lib/featured';
import { t } from '@/shared/copy';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { getApi } from '@/shared/lib/api';
import type { StaffRole } from '@/shared/types/data';
import { setMode } from './fake-api/connection';
import { devSignInAs } from './fake-api/server';
import { getDb } from './fake-api/store';
import { nav } from './helpers/next';
import { rangeText } from './helpers/pages';
import { pickOption } from './helpers/picker';
import { choose } from './helpers/choose';
import { calendarOf, pickDate } from './helpers/date';

const show = (role: StaffRole = 'admin', ui: React.ReactNode = <FeaturedScreen />) => {
  devSignInAs(role);
  nav.path = '/featured';
  return render(<Providers><AdminShell>{ui}</AdminShell></Providers>);
};
const row = (name: string) => screen.getByRole('rowheader', { name }).closest('tr') as HTMLElement;

describe('featured list', () => {
  it('rows by slot then start, with live / scheduled state', async () => {
    show();
    expect(await screen.findByText(rangeText(4))).toBeInTheDocument();
    expect(within(row('Face pull')).getByText(t('featured.state_live'))).toBeInTheDocument();
    expect(within(row('Face pull')).getByText('1 Dec 2026')).toBeInTheDocument();
    const scheduled = screen.getAllByRole('rowheader').find((h) => within(h.closest('tr') as HTMLElement).queryByText(t('featured.state_scheduled')));
    expect(scheduled).toBeDefined();
    const slots = screen.getAllByRole('row').slice(1).map((r) => r.querySelector('td')?.textContent);
    expect(slots[0]).toBe(t('featured.slot_explore_exercise'));
  });
  it('row actions are icon buttons: Edit then Remove, named and titled from copy, Remove in the danger outline', async () => {
    show();
    await screen.findByText(rangeText(4));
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
  it('the server pages the list; the Where filter narrows it to one slot', async () => {
    const user = userEvent.setup();
    show();
    await screen.findByText(rangeText(4));
    await choose(user, screen.getByRole('combobox', { name: /^Where/ }), t('featured.slot_home_program'));
    expect(await screen.findByText(rangeText(2))).toBeInTheDocument();
    expect(screen.queryByRole('rowheader', { name: 'Face pull' })).toBeNull();
    await user.click(screen.getByRole('button', { name: t('common.clear_filters') }));
    expect(await screen.findByText(rangeText(4))).toBeInTheDocument();
  });
  it('offline: the error state with Retry', async () => {
    setMode('offline');
    show();
    expect(await screen.findByText(t('common.load_error_offline'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('common.retry') })).toBeInTheDocument();
  });
  it.each<[StaffRole, boolean]>([['admin', true], ['content_editor', true], ['support', false]])('%s: schedule / edit / remove shown = %s', async (role, can) => {
    show(role);
    await screen.findByText(rangeText(4));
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
    await screen.findByText(rangeText(4));
    await user.click(screen.getByRole('button', { name: t('featured.add') }));
    const dlg = await screen.findByRole('dialog', { name: t('featured.add') });
    expect(within(dlg).getByText(t('common.required_legend'))).toBeInTheDocument();
    expect(within(dlg).getByRole('combobox', { name: /^Item/ })).toBeDisabled();
    await user.click(within(dlg).getByRole('button', { name: t('featured.schedule_confirm') }));
    for (const k of ['slot_required', 'item_required', 'start_required', 'end_required'] as const) {
      expect(within(dlg).getByText(t(`featured.validation.${k}`))).toBeInTheDocument();
    }
    expect(within(dlg).getByLabelText(/^Where/)).toHaveFocus();

    await choose(user, within(dlg).getByRole('combobox', { name: /^Where/ }), t('featured.slot_home_program'));
    await pickOption(user, within(dlg).getByRole('combobox', { name: /^Item/ }), 'full body', 'Full body, 3 days');
    await pickDate(user, screen.getByRole('combobox', { name: /^Start date/ }), '2026-12-10');
    // End can't be before Start in the calendar: those days are disabled
    const end = screen.getByRole('combobox', { name: /^End date/ });
    await user.click(end);
    expect(calendarOf(end).querySelector('[data-day="2026-12-09"] button')).toBeDisabled();
    await pickDate(user, end, '2026-12-12');
    expect(within(dlg).getByRole('combobox', { name: /^Start date/ })).toHaveTextContent('10 Dec 2026');
    // moving Start past End still gets the check on Save
    await pickDate(user, screen.getByRole('combobox', { name: /^Start date/ }), '2026-12-14');
    await user.click(within(dlg).getByRole('button', { name: t('featured.schedule_confirm') }));
    expect(within(dlg).getByText(t('featured.validation.end_before_start'))).toBeInTheDocument();
    await pickDate(user, screen.getByRole('combobox', { name: /^Start date/ }), '2026-12-10');
    await user.click(within(dlg).getByRole('button', { name: t('featured.schedule_confirm') }));
    // the server sees every entry: its 409 names the clashing one under Start date
    expect(await within(dlg).findByText(/Choose dates that don't overlap/, { selector: '.field-err span' })).toBeInTheDocument();

    await pickDate(user, screen.getByRole('combobox', { name: /^Start date/ }), '2027-01-04');
    await pickDate(user, screen.getByRole('combobox', { name: /^End date/ }), '2027-01-10');
    await user.click(within(dlg).getByRole('button', { name: t('featured.schedule_confirm') }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByText(t('featured.toast_saved'))).toBeInTheDocument();
    expect(await screen.findByText(rangeText(5))).toBeInTheDocument();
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
    await screen.findByText(rangeText(4));
    await user.click(screen.getByRole('button', { name: t('featured.add') }));
    const dlg = await screen.findByRole('dialog');
    await choose(user, within(dlg).getByRole('combobox', { name: /^Where/ }), t('featured.slot_home_program'));
    await pickOption(user, within(dlg).getByRole('combobox', { name: /^Item/ }), 'draft', `Draft plan (${t('common.draft_tag')})`);
    await pickDate(user, screen.getByRole('combobox', { name: /^Start date/ }), '2027-02-01');
    await pickDate(user, screen.getByRole('combobox', { name: /^End date/ }), '2027-02-02');
    await user.click(within(dlg).getByRole('button', { name: t('featured.schedule_confirm') }));
    expect(within(dlg).getByText(t('featured.validation.item_draft', { name: 'Draft plan' }))).toBeInTheDocument();
  });
  it('edit keeps its own dates free and saves', async () => {
    const user = userEvent.setup();
    show('content_editor');
    await screen.findByText(rangeText(4));
    await user.click(within(row('Face pull')).getByRole('button', { name: t('featured.edit_item', { name: 'Face pull' }) }));
    const dlg = await screen.findByRole('dialog', { name: t('featured.edit_item', { name: 'Face pull' }) });
    await pickDate(user, screen.getByRole('combobox', { name: /^End date/ }), '2026-12-20');
    await user.click(within(dlg).getByRole('button', { name: t('common.save') }));
    expect(await screen.findByText(t('featured.toast_saved'))).toBeInTheDocument();
    expect(getDb().featured.find((f) => f.id === 'f_003')?.end).toBe('2026-12-20');
  });
});

describe('remove with Undo', () => {
  const removeFacePull = async (user: ReturnType<typeof userEvent.setup>) => {
    await screen.findByText(rangeText(4));
    await user.click(within(row('Face pull')).getByRole('button', { name: /^Remove Face pull/ }));
    const dlg = await screen.findByRole('alertdialog', { name: t('featured.remove_title', { name: 'Face pull', slot: t('featured.slot_explore_exercise') }) });
    await user.click(within(dlg).getByRole('button', { name: t('featured.remove_confirm') }));
    expect(await screen.findByText(t('featured.toast_removed'))).toBeInTheDocument();
    await screen.findByText(rangeText(3));
  };
  it('Undo puts the entry back and says so', async () => {
    const user = userEvent.setup();
    show();
    await removeFacePull(user);
    await user.click(screen.getByRole('button', { name: t('toast.undo') }));
    expect(await screen.findByText(t('toast.featured_restored', { name: 'Face pull' }))).toBeInTheDocument();
    expect(await screen.findByText(rangeText(4))).toBeInTheDocument();
  });
  it('Undo after the dates were taken: a warning, nothing restored', async () => {
    const user = userEvent.setup();
    show();
    await removeFacePull(user);
    await getApi().featured.create({ slot: 'explore_exercise', item_id: 'flat_bench_press', start: '2026-12-05', end: '2026-12-06' });
    await user.click(screen.getByRole('button', { name: t('toast.undo') }));
    expect(await screen.findByText(t('toast.undo_clash', { name: 'Flat bench press' }))).toBeInTheDocument();
    expect(getDb().featured.some((f) => f.id === 'f_003')).toBe(false);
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
    const er = validateSchedule({ slot: 'explore_exercise', item: { id: 'x', name: 'X', draft: false }, start: 'garbage', end: '2026-01-01' }, [{ id: 'explore_exercise', source: 'exercises' }]);
    expect(Object.keys(er)).toEqual(['start']);
  });
});
