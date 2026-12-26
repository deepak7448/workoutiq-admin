/* User details (2a, user mockup 2026-12-25): the header, the four cards, which actions each role sees, and every
   change (suspend / restore, role, password reset, delete) with its confirm step, toast and the fake server's rules. */
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { t, tn } from '@/shared/copy';
import { getApi } from '@/shared/lib/api';
import { fmtDate } from '@/shared/lib/format';
import { UserDetailScreen } from '@/features/users/components/UserDetailScreen';
import { setMode } from './fake-api/connection';
import { devSignInAs } from './fake-api/server';
import { db, expectToast, renderScreen } from './helpers/people';
import { nav } from './helpers/next';
import { choose } from './helpers/choose';

const region = (key: Parameters<typeof t>[0]) => screen.getByRole('region', { name: t(key) });
const actionsCard = () => region('users.card_actions');
/** The visible rows of Account actions, in order. */
const actionRows = () => within(actionsCard()).getAllByRole('listitem').map((li) => li.textContent);

async function open(id: string, role: 'admin' | 'support' = 'admin') {
  devSignInAs(role);
  renderScreen(<UserDetailScreen id={id} />);
  await screen.findByRole('region', { name: t('users.card_details') });
  await screen.findByRole('region', { name: t('users.card_summary') });
}

describe('user details: layout', () => {
  it('header: avatar, name, tags, email and dates; no action buttons', async () => {
    await open('u_002');
    const header = screen.getByRole('heading', { level: 1, name: 'Diya R.' }).closest('header')!;
    expect(header).toHaveClass('ph-card');
    expect(header.querySelector('.avatar-lg')).toHaveTextContent('DR');
    expect(within(header).getByText(t('users.plan_free'))).toBeInTheDocument();
    expect(within(header).getByText(t('users.status_active'))).toBeInTheDocument();
    expect(within(header).getByText(t('users.role_user')).closest('.tag')).toBeInTheDocument();
    expect(header.querySelector('.lead')).toHaveTextContent(`diya.r@example.com · ${t('users.joined_on', { date: fmtDate('2026-09-04') })}`);
    expect(within(header).queryByRole('button')).toBeNull();
    for (const key of ['users.card_details', 'users.card_actions', 'users.card_summary', 'users.card_recent'] as const) expect(region(key)).toBeInTheDocument();
    expect(document.querySelector('.user-cols')).toBeInTheDocument();
  });
  it('Account details: email with a copy button, plan (no Change plan), no user ID, privacy note', async () => {
    const user = userEvent.setup();
    await open('u_002');
    const card = region('users.card_details');
    expect(card).toHaveTextContent(t('users.detail_privacy_note'));
    expect(within(card).queryByText('u_002')).toBeNull(); // no user ID row
    expect(within(card).queryByRole('link')).toBeNull(); // the plan comes from the stores: no Change plan link
    await user.click(within(card).getByRole('button', { name: t('users.copy_email') }));
    await expectToast(t('users.toast_copied'));
    expect(await navigator.clipboard.readText()).toBe('diya.r@example.com');
  });
  it('Activity summary: four totals for the last 14 days and the daily chart', async () => {
    await open('u_002');
    const card = region('users.card_summary');
    // the fake puts one 45-minute workout on each of the last 14 days for someone with 41 logged
    const tile = (label: string) => within(card).getByText(label).closest('.tile')!;
    expect(tile(t('users.kpi_workouts'))).toHaveTextContent('14');
    expect(tile(t('users.kpi_plans'))).toHaveTextContent('1');
    expect(tile(t('users.kpi_active_days'))).toHaveTextContent('14');
    expect(tile(t('users.kpi_minutes'))).toHaveTextContent('630');
    expect(tile(t('users.kpi_plans'))).toHaveClass('tile-inset');
    expect(tile(t('users.kpi_plans'))).not.toHaveClass('card'); // never a card in a card
    expect(within(card).getByRole('heading', { level: 3, name: t('users.chart_title', { days: 14 }) })).toBeInTheDocument();
    expect(within(card).getByRole('img')).toHaveAccessibleName(expect.stringContaining(t('users.chart_title', { days: 14 })));
  });
  it('no workouts: the empty state instead of the chart, and no button in it', async () => {
    await open('u_021');
    const card = region('users.card_summary');
    expect(within(card).getByText(t('users.chart_empty_title'))).toBeInTheDocument();
    expect(within(card).getByText(t('users.chart_empty_body', { days: 14 }))).toBeInTheDocument();
    expect(within(card).queryByRole('img')).toBeNull();
    expect(within(card).queryByRole('button')).toBeNull();
  });
  it('Recent activity: each event with its line, who did it and when; empty when nothing happened', async () => {
    await open('u_006');
    const feed = within(region('users.card_recent')).getByRole('list');
    expect(feed).toHaveTextContent(t('users.event_user_suspend'));
    expect(feed).toHaveTextContent(`${t('users.event_by_staff', { name: 'Meera K.' })} · 3 Nov 2026`);
  });
  it('Recent activity empty state', async () => {
    await open('u_002');
    expect(region('users.card_recent')).toHaveTextContent(t('users.recent_empty'));
  });
});

describe('user details: who sees which action', () => {
  it('admin on an app user: every row; Role is a select', async () => {
    await open('u_002');
    expect(actionRows()).toEqual([t('users.reset_password'), t('users.suspend_account'), t('users.delete_account')]);
    expect(within(actionsCard()).getByRole('button', { name: t('users.delete_account') })).toHaveClass('action-row-danger');
    expect(within(actionsCard()).getByRole('button', { name: t('users.suspend_account') })).toHaveClass('action-row-danger');
    expect(screen.getByRole('combobox', { name: t('users.col_role') })).toHaveTextContent(t('users.role_user'));
  });
  it('support on an app user: no role change, no delete; Role is a tag', async () => {
    await open('u_002', 'support');
    expect(actionRows()).toEqual([t('users.reset_password'), t('users.suspend_account')]);
    expect(screen.queryByLabelText(t('users.col_role'))).toBeNull();
  });
  it('support on a staff account: no actions card, and the note says why', async () => {
    await open('u_023', 'support');
    expect(screen.queryByRole('region', { name: t('users.card_actions') })).toBeNull(); // nothing left to do: no card
    expect(screen.getByText(t('users.staff_admin_only_note'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('users.reset_password') })).toBeNull();
  });
  it('admin on a staff account: role, reset and suspend, no delete; the note says why', async () => {
    await open('u_024');
    expect(actionRows()).toEqual([t('users.reset_password'), t('users.suspend_account')]);
    expect(screen.getByText(t('users.staff_cant_delete'))).toBeInTheDocument();
  });
  it('own account: no role select, no reset, no suspend, no delete', async () => {
    await open('u_022');
    expect(screen.getByText(t('users.staff_self_note'))).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: t('users.card_actions') })).toBeNull(); // nothing left to do: no card
    expect(screen.queryByLabelText(t('users.col_role'))).toBeNull();
    expect(screen.queryByRole('button', { name: t('users.suspend') })).toBeNull();
  });
  it('a suspended account: Restore (not a danger row), no password reset', async () => {
    await open('u_006');
    expect(actionRows()).toEqual([t('users.restore_account'), t('users.delete_account')]);
    expect(within(actionsCard()).getByRole('button', { name: t('users.restore_account') })).not.toHaveClass('action-row-danger');
  });
  it('unknown id: not found with a way back', async () => {
    devSignInAs('admin');
    renderScreen(<UserDetailScreen id="u_999" />);
    expect(await screen.findByText(t('users.not_found'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t('users.back_to_list') })).toHaveAttribute('href', '/users');
  });
});

describe('user details: changes', () => {
  it('suspend and restore, each confirmed, with toasts and audit entries; Recent activity updates', async () => {
    const user = userEvent.setup();
    await open('u_002', 'support');
    await user.click(screen.getByRole('button', { name: t('users.suspend_account') }));
    const dlg = screen.getByRole('alertdialog', { name: t('users.suspend_title', { name: 'Diya R.' }) });
    await user.click(within(dlg).getByRole('button', { name: t('users.suspend_confirm') }));
    await expectToast(t('users.toast_suspended'));
    expect(db().users.find((u) => u.id === 'u_002')?.status).toBe('suspended');
    expect(db().audit.at(-1)?.action).toBe('user.suspend');
    await waitFor(() => expect(region('users.card_recent')).toHaveTextContent(t('users.event_user_suspend')));
    await user.click(await screen.findByRole('button', { name: t('users.restore_account') }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: t('users.restore_confirm') }));
    await expectToast(t('users.toast_restored'));
    expect(db().users.find((u) => u.id === 'u_002')?.status).toBe('active');
  });
  it('change role: picking a role asks first; Cancel keeps it; Confirm saves, toasts and is logged', async () => {
    const user = userEvent.setup();
    await open('u_002');
    const select = screen.getByRole('combobox', { name: t('users.col_role') });
    await choose(user, select, t('top_bar.role_support'));
    const title = t('users.role_title', { name: 'Diya R.', role: t('top_bar.role_support') });
    await user.click(within(screen.getByRole('dialog', { name: title })).getByRole('button', { name: t('common.cancel') }));
    expect(select).toHaveTextContent(t('users.role_user'));
    expect(db().users.find((u) => u.id === 'u_002')?.role).toBe('user');
    await choose(user, select, t('top_bar.role_support')); // the same pick again still asks
    const dlg = screen.getByRole('dialog', { name: title });
    expect(dlg).toHaveTextContent(t('users.role_body'));
    await user.click(within(dlg).getByRole('button', { name: t('users.role_confirm') }));
    await expectToast(t('users.toast_role_changed'));
    expect(db().users.find((u) => u.id === 'u_002')?.role).toBe('support');
    expect(db().audit.at(-1)?.action).toBe('user.role');
    await waitFor(() => expect(region('users.card_recent')).toHaveTextContent(t('users.event_user_role')));
    expect(screen.getByRole('combobox', { name: t('users.col_role') })).toHaveTextContent(t('top_bar.role_support'));
  });
  it('changing a staff account\'s role says they will be signed out', async () => {
    const user = userEvent.setup();
    await open('u_024');
    await choose(user, screen.getByRole('combobox', { name: t('users.col_role') }), t('users.role_user'));
    expect(screen.getByRole('dialog')).toHaveTextContent(t('users.role_body_signout'));
  });
  it('reset password: confirm names their email; sent once, then the wait is shown', async () => {
    const user = userEvent.setup();
    await open('u_002');
    await user.click(within(actionsCard()).getByRole('button', { name: t('users.reset_password') }));
    const dlg = screen.getByRole('dialog', { name: t('users.reset_title', { name: 'Diya R.' }) });
    expect(dlg).toHaveTextContent(t('users.reset_body', { email: 'diya.r@example.com' }));
    await user.click(within(dlg).getByRole('button', { name: t('users.reset_confirm') }));
    await expectToast(t('users.toast_reset_sent'));
    expect(db().audit.at(-1)?.action).toBe('user.password_reset');
    await waitFor(() => expect(region('users.card_recent')).toHaveTextContent(t('users.event_user_password_reset')));
    await user.click(within(actionsCard()).getByRole('button', { name: t('users.reset_password') })); // again, within the wait
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: t('users.reset_confirm') }));
    await expectToast(tn('users.reset_rate_limited', 1));
  });
  it('delete from Account actions needs the email typed exactly; then goes to Users and toasts', async () => {
    const user = userEvent.setup();
    await open('u_002');
    await user.click(within(actionsCard()).getByRole('button', { name: t('users.delete_account') }));
    const dlg = screen.getByRole('alertdialog', { name: t('users.delete_title', { name: 'Diya R.' }) });
    const input = within(dlg).getByLabelText(t('users.delete_type_label', { email: 'diya.r@example.com' }));
    await user.type(input, 'wrong@example.com');
    await user.click(within(dlg).getByRole('button', { name: t('users.delete_confirm') }));
    expect(within(dlg).getByText(t('users.delete_type_mismatch', { email: 'diya.r@example.com' }))).toBeInTheDocument();
    await expectToast(t('toast.invalid_one'));
    await user.clear(input);
    await user.type(input, 'diya.r@example.com');
    await user.click(within(dlg).getByRole('button', { name: t('users.delete_confirm') }));
    await expectToast(t('users.toast_deleted'));
    expect(nav.push).toHaveBeenCalledWith('/users');
    expect(db().users.some((u) => u.id === 'u_002')).toBe(false);
  });
  it('offline: one error toast, nothing changes, the dialog stays open', async () => {
    const user = userEvent.setup();
    await open('u_002');
    await user.click(screen.getByRole('button', { name: t('users.suspend_account') }));
    act(() => { setMode('offline'); });
    await user.click(screen.getByRole('button', { name: t('users.suspend_confirm') }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(t('toast.action_error_offline', { action: t('users.suspend_confirm') })));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(db().users.find((u) => u.id === 'u_002')?.status).toBe('active');
  });
});

describe('fake server: the user page rules', () => {
  it('role: admin only, never yourself, only known roles', async () => {
    devSignInAs('support');
    await expect(getApi().users.setRole('u_002', 'admin')).rejects.toMatchObject({ kind: 'forbidden' });
    devSignInAs('admin');
    await expect(getApi().users.setRole('u_022', 'user')).rejects.toMatchObject({ kind: 'conflict', msg: { key: 'conflict.self' } });
    await expect(getApi().users.setRole('u_002', 'owner' as never)).rejects.toMatchObject({ kind: 'validation' });
  });
  it('reset: not yourself, not a suspended account, a staff account only by an admin', async () => {
    devSignInAs('admin');
    await expect(getApi().users.sendPasswordReset('u_022')).rejects.toMatchObject({ kind: 'conflict', msg: { key: 'conflict.self' } });
    await expect(getApi().users.sendPasswordReset('u_006')).rejects.toMatchObject({ kind: 'conflict', msg: { key: 'conflict.suspended' } });
    devSignInAs('support');
    await expect(getApi().users.sendPasswordReset('u_023')).rejects.toMatchObject({ kind: 'forbidden' });
  });
  it('activity: 7, 14 or 30 days, else a 422; an unknown user is not found', async () => {
    devSignInAs('support');
    expect((await getApi().users.activity('u_002', { days: 30 })).points).toHaveLength(30);
    await expect(getApi().users.activity('u_002', { days: 5 as never })).rejects.toMatchObject({ kind: 'validation' });
    await expect(getApi().users.activity('u_002', { days: 90 as never })).rejects.toMatchObject({ kind: 'validation' });
    await expect(getApi().users.activity('u_999')).rejects.toMatchObject({ kind: 'not_found' });
  });
});
