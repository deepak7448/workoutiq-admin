import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SignInForm } from '@/features/auth/components/SignInForm';
import { t } from '@/shared/copy';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { getApi } from '@/shared/lib/api';
import { useQuery } from '@/shared/lib/api/query';
import { LoadState } from '@/shared/ui/States';
import { setMode } from './fake-api/connection';
import { devSignInAs } from './fake-api/server';
import { DEMO_AUTH } from './fake-api/data';
import { nav } from './helpers/next';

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
  it('offline shows the banner', () => {
    devSignInAs('admin');
    setMode('offline');
    shell('/dashboard');
    expect(screen.getByText(t('common.offline_banner'))).toBeInTheDocument();
  });
});

describe('sign in', () => {
  it('field errors under fields + error toast; then wrong password line; then success', async () => {
    const user = userEvent.setup();
    render(<Providers><SignInForm /></Providers>);
    await user.click(screen.getByRole('button', { name: t('sign_in.submit') }));
    expect(await screen.findByText(t('sign_in.error_email_required'))).toBeInTheDocument();
    expect(screen.getByLabelText(t('sign_in.email_label'))).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(t('sign_in.email_label'))).toHaveFocus();
    await user.type(screen.getByLabelText(t('sign_in.email_label')), 'meera.k@example.com');
    await user.type(screen.getByLabelText(t('sign_in.password_label')), 'nope');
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
