import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SignInForm } from '@/features/auth/components/SignInForm';
import { t } from '@/shared/copy';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { __setApiForTests, getApi } from '@/shared/lib/api';
import { useQuery } from '@/shared/lib/api/query';
import { LoadState } from '@/shared/ui/States';
import { setMode } from './fake-api/connection';
import { createFakeApi, devSignInAs } from './fake-api/server';
import { DEMO_AUTH } from './fake-api/data';
import { nav } from './helpers/next';
import { db } from './helpers/people';

const shell = (path: string, body = <h1 data-page-title tabIndex={-1}>Screen body</h1>) => {
  nav.path = path;
  return render(<Providers><AdminShell>{body}</AdminShell></Providers>);
};

describe('route guard', () => {
  it('signed out: redirects to sign-in with ?next', async () => {
    shell('/users/u_002');
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/sign-in?next=%2Fusers%2Fu_002'));
    expect(screen.queryByText('Screen body')).toBeNull();
  });
  // a new tab or a bookmark: sessionStorage is empty, the NextAuth cookie decides
  const withServerSession = (role: Parameters<typeof devSignInAs>[0]) => {
    const api = createFakeApi();
    api.auth.restore = vi.fn(async () => { devSignInAs(role); });
    __setApiForTests(api);
    return api.auth.restore;
  };
  it('new tab with a valid sign-in cookie: the shell restores the session and renders signed in, no redirect', async () => {
    const restore = withServerSession('content_editor');
    shell('/exercises');
    expect(await screen.findByText('Screen body')).toBeInTheDocument();
    expect(restore).toHaveBeenCalledTimes(1);
    // the cookie's role drives the nav: an editor has no Users
    expect(screen.getAllByRole('navigation', { name: t('nav.label') })[0]).not.toHaveTextContent(t('nav.users'));
    expect(nav.replace).not.toHaveBeenCalled();
  });
  it('new tab without a valid sign-in cookie: loading screen during the check, then sign-in', async () => {
    const restore = withServerSession(null);
    shell('/users');
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/sign-in?next=%2Fusers'));
    expect(restore).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Screen body')).toBeNull();
  });
  it('a page that opened signed in does not restore when its session ends: straight to sign-in', async () => {
    const restore = withServerSession('admin');
    devSignInAs('admin');
    shell('/dashboard');
    expect(screen.getByText('Screen body')).toBeInTheDocument();
    act(() => { devSignInAs(null); });
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/sign-in?next=%2Fdashboard'));
    expect(restore).not.toHaveBeenCalled();
  });
  it('a role without view sees access denied in place, and the nav hides the area', () => {
    devSignInAs('content_editor');
    shell('/users');
    expect(screen.getByText(t('access.denied', { area: t('nav.users') }))).toBeInTheDocument();
    expect(screen.queryByText('Screen body')).toBeNull();
    const navEl = screen.getAllByRole('navigation', { name: t('nav.label') })[0];
    expect(navEl).not.toHaveTextContent(t('nav.users'));
    expect(navEl).toHaveTextContent(t('nav.exercises'));
  });
  it('the signed-in shell has no Review tools or demo labels (every record is the server\'s)', () => {
    devSignInAs('admin');
    shell('/dashboard');
    expect(screen.getByText('Screen body')).toBeInTheDocument();
    expect(screen.queryByRole('complementary', { name: t('sidebar.title') })).toBeNull();
    expect(document.querySelector('.tag-sample')).toBeNull();
  });
  it('a role with view sees the screen; current area is aria-current', () => {
    devSignInAs('support');
    shell('/reports/r_001');
    expect(screen.getByText('Screen body')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t('nav.reports') })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: t('shell.skip_link') })).toHaveAttribute('href', '#main');
  });
  it('User reports shows the open-report count from the server, read out as "{n} open"; no badge without reports.view', async () => {
    devSignInAs('support');
    shell('/dashboard');
    const open = (await getApi().reports.list({ filters: { status: 'open' }, limit: 1 })).total;
    expect(open).toBeGreaterThan(0);
    const link = (await screen.findAllByRole('link', { name: `${t('nav.reports')} ${t('nav.open_reports_sr', { n: open })}` }))[0];
    expect(link.querySelector('.nv-badge [aria-hidden="true"]')).toHaveTextContent(String(open));
  });
  it('no open reports: no badge', async () => {
    devSignInAs('admin');
    for (const r of db().reports) r.status = 'resolved';
    shell('/dashboard');
    await waitFor(() => expect(screen.getAllByRole('link', { name: t('nav.reports') }).length).toBeGreaterThan(0));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(document.querySelector('.nv-badge')).toBeNull();
  });
  it('offline shows the banner', () => {
    devSignInAs('admin');
    setMode('offline');
    shell('/dashboard');
    expect(screen.getByText(t('common.offline_banner'))).toBeInTheDocument();
  });
});

describe('sign in', () => {
  it('the button is off until both fields are filled (user 2026-12-24); then wrong password line; then success', async () => {
    const user = userEvent.setup();
    render(<Providers><SignInForm /></Providers>);
    const submit = () => screen.getByRole('button', { name: t('sign_in.submit') });
    expect(submit()).toHaveAttribute('data-off');
    await user.click(submit());
    expect(screen.queryByText(t('sign_in.error_email_required'))).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    await user.type(screen.getByLabelText(t('sign_in.email_label')), 'meera.k@example.com');
    expect(submit()).toHaveAttribute('data-off');
    await user.type(screen.getByLabelText(t('sign_in.password_label')), 'nope');
    expect(submit()).not.toHaveAttribute('data-off');
    await user.click(screen.getByRole('button', { name: t('sign_in.submit') }));
    expect(await screen.findByText(t('sign_in.error_wrong'))).toBeInTheDocument();
    await user.clear(screen.getByLabelText(t('sign_in.password_label')));
    await user.type(screen.getByLabelText(t('sign_in.password_label')), DEMO_AUTH.demo_password);
    await user.click(screen.getByRole('button', { name: t('sign_in.submit') }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/dashboard'));
  });
  it('offline: one error toast, no Retry, button described by it', async () => {
    const user = userEvent.setup();
    setMode('offline');
    render(<Providers><SignInForm /></Providers>);
    await user.type(screen.getByLabelText(t('sign_in.email_label')), 'meera.k@example.com');
    await user.type(screen.getByLabelText(t('sign_in.password_label')), 'x');
    await user.click(screen.getByRole('button', { name: t('sign_in.submit') }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(t('toast.signin_error_offline')));
    expect(screen.getByRole('button', { name: t('sign_in.submit') }).getAttribute('aria-describedby')).toContain('acterr-signin');
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull();
  });
  it('header Staff only tag and footer line; no refusal box until a refusal', () => {
    render(<Providers><SignInForm /></Providers>);
    expect(screen.getByText(t('sign_in.staff_tag'))).toBeInTheDocument();
    expect(screen.getByText(t('sign_in.footer'))).toBeInTheDocument();
    expect(screen.getByText(t('shell.console_name'))).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: t('sign_in.not_staff_title') })).toBeNull();
    expect(screen.queryByRole('group', { name: t('sign_in.error_title') })).toBeNull();
  });
  it('a non-staff account: the Access restricted box takes focus and describes the email field', async () => {
    const user = userEvent.setup();
    render(<Providers><SignInForm /></Providers>);
    await user.type(screen.getByLabelText(t('sign_in.email_label')), 'diya.r@example.com');
    await user.type(screen.getByLabelText(t('sign_in.password_label')), DEMO_AUTH.demo_password);
    await user.click(screen.getByRole('button', { name: t('sign_in.submit') }));
    const box = await screen.findByRole('group', { name: t('sign_in.not_staff_title') });
    expect(box).toHaveAccessibleDescription(t('sign_in.not_staff'));
    await waitFor(() => expect(box).toHaveFocus());
    expect(screen.getByLabelText(t('sign_in.email_label')).getAttribute('aria-describedby')).toContain('si-err');
    expect(nav.replace).not.toHaveBeenCalled();
  });
  it('a wrong password uses the same box with its own title', async () => {
    const user = userEvent.setup();
    render(<Providers><SignInForm /></Providers>);
    await user.type(screen.getByLabelText(t('sign_in.email_label')), 'meera.k@example.com');
    await user.type(screen.getByLabelText(t('sign_in.password_label')), 'nope');
    await user.click(screen.getByRole('button', { name: t('sign_in.submit') }));
    const box = await screen.findByRole('group', { name: t('sign_in.error_title') });
    expect(box).toHaveAccessibleDescription(t('sign_in.error_wrong'));
    await waitFor(() => expect(box).toHaveFocus());
  });
});

function UsersCount() {
  const q = useQuery('users', (api, signal) => api.users.list({ signal }));
  return <LoadState q={q} area="users">{(page) => <p>{page.items.length} users</p>}</LoadState>;
}

describe('query states', () => {
  it('offline -> error state with Retry; the connection coming back restarts the load', async () => {
    devSignInAs('admin');
    setMode('offline');
    render(<Providers><UsersCount /></Providers>);
    expect(await screen.findByRole('button', { name: t('common.retry') })).toBeInTheDocument();
    expect(document.querySelector('.st-err')).toHaveTextContent(t('users.error_offline'));
    act(() => { setMode('normal'); });
    expect(await screen.findByText(/\d+ users/)).toBeInTheDocument();
  });
  it('Retry runs the load again in the current mode', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    devSignInAs('admin');
    setMode('server_error');
    render(<Providers><UsersCount /></Providers>);
    await act(async () => { await vi.advanceTimersByTimeAsync(1600); });
    expect(document.querySelector('.st-err')).toHaveTextContent(t('users.error_server'));
    await user.click(screen.getByRole('button', { name: t('common.retry') }));
    expect(document.querySelector('.st-err')).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(1600); });
    expect(document.querySelector('.st-err')).toHaveTextContent(t('users.error_server'));
  });
  it('a failed load looks like the error page: badge, title, the area line, Retry and the Dashboard', async () => {
    devSignInAs('admin');
    nav.path = '/users';
    setMode('offline');
    render(<Providers><UsersCount /></Providers>);
    const box = await screen.findByRole('region', { name: t('common.load_error_title_offline') });
    expect(box).toHaveClass('err-page');
    expect(within(box).getByRole('heading', { level: 2 })).toHaveTextContent(t('common.load_error_title_offline'));
    expect(box).toHaveTextContent(t('users.error_offline'));
    expect(within(box).getByRole('link', { name: t('access.go_dashboard') })).toHaveAttribute('href', '/dashboard');
  });
  it('inline keeps the small box (one card of a page): no title, no Dashboard link', async () => {
    devSignInAs('admin');
    setMode('offline');
    const Inline = () => <LoadState q={useQuery('users:inline', (api, signal) => api.users.list({ signal }))} area="users" inline>{() => null}</LoadState>;
    render(<Providers><Inline /></Providers>);
    expect(await screen.findByRole('button', { name: t('common.retry') })).toBeInTheDocument();
    expect(document.querySelector('.st-err')).not.toHaveClass('err-page');
    expect(screen.queryByRole('link', { name: t('access.go_dashboard') })).toBeNull();
  });
  it('sign-out drops loaded data: the next person never sees it, even for a moment (S8)', async () => {
    devSignInAs('admin');
    const first = render(<Providers><UsersCount /></Providers>);
    expect(await screen.findByText(/\d+ users/)).toBeInTheDocument();
    first.unmount();
    await getApi().auth.signOut();
    devSignInAs('admin');
    render(<Providers><UsersCount /></Providers>);
    expect(screen.queryByText(/\d+ users/)).toBeNull();
  });
  it('slow shows the slow line after 10 s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    devSignInAs('admin');
    setMode('slow');
    render(<Providers><UsersCount /></Providers>);
    await act(async () => { await vi.advanceTimersByTimeAsync(10_100); });
    expect(screen.getByText(t('common.slow_line'))).toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
    expect(await screen.findByText(/\d+ users/)).toBeInTheDocument();
  });
});
