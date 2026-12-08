import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { t } from '@/shared/copy';
import { ADMIN_DEMO } from '@/shared/data/admin';
import { UserDetailScreen } from '@/features/users/components/UserDetailScreen';
import { UsersScreen } from '@/features/users/components/UsersScreen';
import { filterUsers, NO_FILTERS } from '@/features/users/lib/users';
import { setMode } from '@/shared/lib/api/connection';
import { devSignInAs } from '@/shared/lib/api/mock/server';
import { db, expectToast, renderScreen } from './helpers/people';
import { nav } from './helpers/next';

const N = ADMIN_DEMO.users.length;

describe('users list', () => {
  it('lists every user with a Sample data tag; names link to details', async () => {
    devSignInAs('support');
    renderScreen(<UsersScreen />);
    const table = await screen.findByRole('table', { name: t('users.title') });
    expect(screen.getByText(t('common.rows_count', { n: N }))).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'Diya R.' })).toHaveAttribute('href', '/users/u_002');
    expect(within(table).getByText(t('users.demo_user_tag'))).toBeInTheDocument();
    expect(document.querySelector('.tag-sample')).not.toBeNull();
  });
  it('search (debounced) + filters narrow the list, Clear filters resets; no match shows the empty state', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<UsersScreen />);
    await screen.findByRole('table', { name: t('users.title') });
    await user.type(screen.getByLabelText(t('users.search_label')), 'diya');
    await waitFor(() => expect(screen.getByText(t('common.showing_filtered', { n: 1, total: N }))).toBeInTheDocument());
    await user.selectOptions(screen.getByLabelText(t('users.filter_role')), 'admin');
    expect(await screen.findByText(t('users.empty_title'))).toBeInTheDocument();
    await user.click(within(document.querySelector<HTMLElement>('.empty')!).getByRole('button', { name: t('users.empty_action') }));
    expect(await screen.findByText(t('common.rows_count', { n: N }))).toBeInTheDocument();
    expect(screen.getByLabelText(t('users.search_label'))).toHaveValue('');
  });
  it('filter helper: plan, status and role', () => {
    const rows = ADMIN_DEMO.users;
    expect(filterUsers(rows, NO_FILTERS)).toBe(rows);
    expect(filterUsers(rows, { ...NO_FILTERS, role: 'support' }).map((u) => u.id)).toEqual(['u_024']);
    expect(filterUsers(rows, { ...NO_FILTERS, status: 'suspended' }).every((u) => u.status === 'suspended')).toBe(true);
    expect(filterUsers(rows, { ...NO_FILTERS, q: 'EXAMPLE.COM', plan: 'premium' }).every((u) => u.plan === 'premium')).toBe(true);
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
