import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { t } from '@/shared/copy';
import { getApi } from '@/shared/lib/api';
import { fmtAgo, fmtDate } from '@/shared/lib/format';
import { UserDetailScreen } from '@/features/users/components/UserDetailScreen';
import { UsersScreen } from '@/features/users/components/UsersScreen';
import { ADMIN_DEMO } from './fake-api/data';
import { setMode } from './fake-api/connection';
import { devSignInAs } from './fake-api/server';
import { db, expectToast, renderScreen } from './helpers/people';
import { nav } from './helpers/next';
import { rangeText } from './helpers/pages';

const N = ADMIN_DEMO.users.length;

describe('users list', () => {
  it('lists every user (no Sample data tag: the records are the server\'s); names link to details', async () => {
    devSignInAs('support');
    renderScreen(<UsersScreen />);
    const table = await screen.findByRole('table', { name: t('users.title') });
    expect(screen.getByText(rangeText(N))).toBeInTheDocument();
    expect(screen.getByText(t('users.lead'))).toBeInTheDocument();
    const diya = within(table).getByRole('link', { name: 'Diya R.' }); // the initials avatar is not read out
    expect(diya).toHaveAttribute('href', '/users/u_002');
    expect(diya.querySelector('.avatar')).toHaveTextContent('DR');
  });
  it('plan and staff roles as tags; an app user\'s role stays plain text', async () => {
    devSignInAs('admin');
    renderScreen(<UsersScreen />);
    const table = await screen.findByRole('table', { name: t('users.title') });
    const row = (name: string) => within(table).getByRole('link', { name }).closest('tr')!;
    expect(within(row('Meera K.')).getByText(t('top_bar.role_admin')).closest('.tag')).toHaveClass('tag-tint', 'tone-accent');
    expect(within(row('Rohan D.')).getByText(t('top_bar.role_content_editor')).closest('.tag')).toHaveClass('tone-violet');
    expect(within(row('Fatima A.')).getByText(t('top_bar.role_support')).closest('.tag')).toBeInTheDocument();
    expect(within(row('Diya R.')).getByText(t('users.role_user')).closest('.tag')).toBeNull();
    expect(within(row('Aarav S.')).getByText(t('users.plan_premium')).closest('.tag')).toHaveClass('tone-gold');
    expect(within(table).queryByText(t('users.demo_user_tag'))).toBeNull(); // the server sends no demo flag
    expect(document.querySelector('.tag-sample')).toBeNull();
  });
  it('joined and last active read as "3 weeks ago" with the full date in the tooltip; the email column is muted', async () => {
    devSignInAs('admin');
    renderScreen(<UsersScreen />);
    const table = await screen.findByRole('table', { name: t('users.title') });
    const diya = ADMIN_DEMO.users.find((u) => u.id === 'u_002')!;
    const row = within(table).getByRole('link', { name: 'Diya R.' }).closest('tr')!;
    const last = row.querySelector(`time[datetime="${diya.last_active}"]`)!;
    expect(last).toHaveAttribute('title', fmtDate(diya.last_active));
    expect(last).toHaveTextContent(`${fmtAgo(diya.last_active!)}, ${fmtDate(diya.last_active)}`);
    expect(row.querySelector(`time[datetime="${diya.joined}"]`)).toHaveAttribute('title', fmtDate(diya.joined));
    expect(within(row).getByText(diya.email)).toHaveClass('muted');
  });
  it('a click anywhere on a row opens that user (the name stays the one link; the row is not focusable)', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<UsersScreen />);
    const table = await screen.findByRole('table', { name: t('users.title') });
    const row = within(table).getByRole('link', { name: 'Diya R.' }).closest('tr')!;
    expect(row).toHaveClass('row-click');
    expect(row).not.toHaveAttribute('tabindex');
    nav.push.mockClear();
    await user.click(within(row).getByText('diya.r@example.com'));
    expect(nav.push).toHaveBeenCalledWith('/users/u_002');
  });
  it('search (debounced) + filters narrow the list, Clear filters resets; no match shows the empty state', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<UsersScreen />);
    await screen.findByRole('table', { name: t('users.title') });
    await user.type(screen.getByLabelText(t('users.search_label')), 'diya');
    expect(await screen.findByText(rangeText(1))).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(t('users.filter_role')), 'admin');
    expect(await screen.findByText(t('users.empty_title'))).toBeInTheDocument();
    expect(document.querySelectorAll('.empty button')).toHaveLength(1); // the one way out
    await user.click(within(document.querySelector<HTMLElement>('.empty')!).getByRole('button', { name: t('users.empty_action') }));
    expect(await screen.findByText(rangeText(N))).toBeInTheDocument();
    expect(screen.getByLabelText(t('users.search_label'))).toHaveValue('');
  });
  it('Last active filter: the server narrows the list (page 1 again), counts in Clear filters', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<UsersScreen />);
    await screen.findByRole('table', { name: t('users.title') });
    const filter = screen.getByLabelText(t('users.filter_last_active'));
    expect(within(filter).getAllByRole('option').map((o) => o.textContent)).toEqual([
      t('users.last_active_any'), t('users.last_active_7d'), t('users.last_active_30d'), t('users.last_active_over_30d'), t('users.last_active_never'),
    ]);
    // as of 2026-12-06 only Ishaan T. (2 Nov) and Vivaan C. (29 Oct) were last seen more than 30 days ago
    await user.selectOptions(filter, 'over_30d');
    expect(await screen.findByText(rangeText(2))).toBeInTheDocument();
    const table = screen.getByRole('table', { name: t('users.title') });
    expect(within(table).getByRole('link', { name: 'Ishaan T.' })).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'Vivaan C.' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t('common.clear_filters') }));
    expect(await screen.findByText(rangeText(N))).toBeInTheDocument();
    expect(filter).toHaveValue('');
  });
  it('fake server: last_active windows as the backend (over 30 days includes never), a bad value is a 422', async () => {
    devSignInAs('admin');
    db().users.find((u) => u.id === 'u_002')!.last_active = null;
    const names = async (last_active: '7d' | '30d' | 'over_30d' | 'never') =>
      (await getApi().users.list({ filters: { last_active }, sort: 'name', order: 'asc', limit: 500 })).items.map((u) => u.display_name);
    expect(await names('never')).toEqual(['Diya R.']);
    expect(await names('over_30d')).toEqual(['Diya R.', 'Ishaan T.', 'Vivaan C.']);
    const week = await names('7d');
    expect(week).not.toContain('Diya R.');
    expect(week).toContain('Navya L.'); // 30 Nov, 6 days before
    expect(week).not.toContain('Reyansh B.'); // 24 Nov
    expect(await names('30d')).toHaveLength(N - 3);
    await expect(getApi().users.list({ filters: { last_active: 'soon' as never } })).rejects.toMatchObject({ kind: 'validation', fields: { last_active: { key: 'errors.field_invalid' } } });
  });
  it('server error: the error state with Retry', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    devSignInAs('admin');
    setMode('server_error');
    renderScreen(<UsersScreen />);
    await act(async () => { await vi.advanceTimersByTimeAsync(1600); });
    expect(document.querySelector('.st-err')).toHaveTextContent(t('users.error_server'));
  });
});

describe('user details: layout', () => {
  it('the header is the profile card (avatar, name, tags, email and dates, the actions); then Account and Activity cards', async () => {
    devSignInAs('admin');
    renderScreen(<UserDetailScreen id="u_002" />);
    const h1 = await screen.findByRole('heading', { level: 1, name: 'Diya R.' });
    const header = h1.closest('header')!;
    expect(header).toHaveClass('ph-card');
    expect(header.querySelector('.avatar-lg')).toHaveTextContent('DR');
    expect(within(header).getByText(t('users.plan_free'))).toBeInTheDocument();
    expect(within(header).getByText(t('users.status_active'))).toBeInTheDocument();
    expect(within(header).getByText(t('users.role_user')).closest('.tag')).toBeInTheDocument();
    expect(header.querySelector('.lead')).toHaveTextContent(`diya.r@example.com · ${t('users.joined_on', { date: fmtDate('2026-09-04') })}`);
    expect(within(header).getByRole('button', { name: t('users.suspend') })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: t('users.card_account') })).toHaveTextContent(t('users.detail_privacy_note'));
    expect(within(screen.getByRole('region', { name: t('users.card_activity') })).getByRole('rowheader', { name: t('users.col_workouts') })).toBeInTheDocument();
  });
});

describe('user details: RBAC', () => {
  it('admin on an app user: Suspend + Delete', async () => {
    devSignInAs('admin');
    renderScreen(<UserDetailScreen id="u_002" />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Diya R.' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('users.suspend') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('common.delete') })).toBeInTheDocument();
    expect(screen.getByText(t('users.detail_privacy_note'))).toBeInTheDocument();
  });
  it('support: Suspend but no Delete', async () => {
    devSignInAs('support');
    renderScreen(<UserDetailScreen id="u_002" />);
    expect(await screen.findByRole('button', { name: t('users.suspend') })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('common.delete') })).toBeNull();
  });
  it('admin on a staff account: no Delete, says why', async () => {
    devSignInAs('admin');
    renderScreen(<UserDetailScreen id="u_024" />);
    expect(await screen.findByText(t('users.staff_cant_delete'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('common.delete') })).toBeNull();
  });
  it('own account: no Suspend, no Delete', async () => {
    devSignInAs('admin');
    renderScreen(<UserDetailScreen id="u_022" />);
    expect(await screen.findByText(t('users.staff_self_note'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('users.suspend') })).toBeNull();
    expect(screen.queryByRole('button', { name: t('common.delete') })).toBeNull();
  });
  it('unknown id: not found with a way back', async () => {
    devSignInAs('admin');
    renderScreen(<UserDetailScreen id="u_999" />);
    expect(await screen.findByText(t('users.not_found'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t('users.back_to_list') })).toHaveAttribute('href', '/users');
  });
});

describe('user details: actions', () => {
  it('suspend and restore, each confirmed, with toasts and audit entries', async () => {
    const user = userEvent.setup();
    devSignInAs('support');
    renderScreen(<UserDetailScreen id="u_002" />);
    await user.click(await screen.findByRole('button', { name: t('users.suspend') }));
    const dlg = screen.getByRole('alertdialog', { name: t('users.suspend_title', { name: 'Diya R.' }) });
    await user.click(within(dlg).getByRole('button', { name: t('users.suspend_confirm') }));
    await expectToast(t('users.toast_suspended'));
    expect(db().users.find((u) => u.id === 'u_002')?.status).toBe('suspended');
    expect(db().audit.at(-1)?.action).toBe('user.suspend');
    await user.click(await screen.findByRole('button', { name: t('users.restore') }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: t('users.restore_confirm') }));
    await expectToast(t('users.toast_restored'));
    expect(db().users.find((u) => u.id === 'u_002')?.status).toBe('active');
  });
  it('delete needs the email typed exactly; then deletes, goes to Users and toasts', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<UserDetailScreen id="u_002" />);
    await user.click(await screen.findByRole('button', { name: t('common.delete') }));
    const dlg = screen.getByRole('alertdialog', { name: t('users.delete_title', { name: 'Diya R.' }) });
    const input = within(dlg).getByLabelText(t('users.delete_type_label', { email: 'diya.r@example.com' }));
    await user.type(input, 'wrong@example.com');
    await user.click(within(dlg).getByRole('button', { name: t('users.delete_confirm') }));
    expect(within(dlg).getByText(t('users.delete_type_mismatch', { email: 'diya.r@example.com' }))).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveFocus();
    await expectToast(t('toast.invalid_one'));
    expect(db().users.some((u) => u.id === 'u_002')).toBe(true);
    await user.clear(input);
    await user.type(input, 'diya.r@example.com');
    await user.click(within(dlg).getByRole('button', { name: t('users.delete_confirm') }));
    await expectToast(t('users.toast_deleted'));
    expect(nav.push).toHaveBeenCalledWith('/users');
    expect(db().users.some((u) => u.id === 'u_002')).toBe(false);
  });
  it('offline: one error toast, nothing changes, the dialog stays open', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<UserDetailScreen id="u_002" />);
    await user.click(await screen.findByRole('button', { name: t('users.suspend') }));
    act(() => { setMode('offline'); });
    await user.click(screen.getByRole('button', { name: t('users.suspend_confirm') }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(t('toast.action_error_offline', { action: t('users.suspend_confirm') })));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(db().users.find((u) => u.id === 'u_002')?.status).toBe('active');
  });
});
