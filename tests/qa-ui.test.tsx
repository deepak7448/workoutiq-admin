/* QA round (screens): ended session -> Sign in with the page kept in ?next and a notice (Q3, Q10), shared not-found
   state (Q5), staff accounts in User details (Q4), Add with nothing picked (Q8), Review tools and suspended
   accounts + popover closing (Q9, Q10), media upload Cancel says so (Q10). The 3D preview is stubbed. */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MeshEditor } from '@/features/anatomy/components/MeshEditor';
import { SignInForm } from '@/features/auth/components/SignInForm';
import { DashboardScreen } from '@/features/dashboard/components/DashboardScreen';
import { ExerciseEditor } from '@/features/exercises/components/ExerciseEditor';
import { MappingEditor } from '@/features/mapping/components/MappingEditor';
import { MediaDetail } from '@/features/media/components/MediaDetail';
import { MuscleEditor } from '@/features/muscles/components/MuscleEditor';
import { UserDetailScreen } from '@/features/users/components/UserDetailScreen';
import { t } from '@/shared/copy';
import { AdminShell } from '@/shared/layout/AdminShell';
import { DevToolbar } from '@/shared/layout/DevToolbar';
import { Providers } from '@/shared/layout/Providers';
import { ApiError } from '@/shared/lib/api';
import { devSignInAs, readSession } from '@/shared/lib/api/mock/server';
import { getDb } from '@/shared/lib/api/mock/store';
import type { QueryResult } from '@/shared/lib/api/query';
import type { StaffRole } from '@/shared/types/data';
import { LoadState } from '@/shared/ui/States';
import { toasts } from './helpers/people';
import { nav } from './helpers/next';

vi.mock('@/shared/anatomy/AnatomyPreview', () => ({ AnatomyPreview: () => <div data-testid="preview" /> }));

const show = (path: string, ui: ReactNode, role: StaffRole = 'admin') => {
  devSignInAs(role);
  nav.path = path;
  return render(<Providers><AdminShell>{ui}</AdminShell></Providers>);
};
const user = (id: string) => {
  const u = getDb().users.find((x) => x.id === id);
  if (!u) throw new Error(id);
  return u;
};
afterEach(() => { window.history.replaceState(null, '', '/'); });

describe('Q3: an ended session goes to Sign in, keeping the page, and says why', () => {
  it('suspended while signed in: the shell leaves for /sign-in?next=<path+query>; Sign in shows the notice', async () => {
    window.history.replaceState(null, '', '/dashboard?x=1');
    devSignInAs('admin');
    user('u_022').status = 'suspended';
    nav.path = '/dashboard';
    const { unmount } = render(<Providers><AdminShell><DashboardScreen /></AdminShell></Providers>);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith(`/sign-in?next=${encodeURIComponent('/dashboard?x=1')}`));
    expect(readSession()).toBeNull();
    expect(screen.queryByText(t('dashboard.error_server'))).toBeNull();
    unmount();
    nav.replace.mockClear();
    render(<Providers><SignInForm /></Providers>);
    expect(screen.getByText(t('sign_in.session_ended'))).toBeInTheDocument();
    expect(nav.replace).not.toHaveBeenCalled(); // no bounce back to the dashboard
  });
  it('a plain sign-out shows no "session ended" notice', () => {
    render(<Providers><SignInForm /></Providers>);
    expect(screen.queryByText(t('sign_in.session_ended'))).toBeNull();
  });
  it('signed out at /config?x=1: next keeps the query', async () => {
    window.history.replaceState(null, '', '/config?x=1');
    nav.path = '/config';
    render(<Providers><AdminShell><p>x</p></AdminShell></Providers>);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith(`/sign-in?next=${encodeURIComponent('/config?x=1')}`));
  });
  it('LoadState never offers Retry for an ended session', () => {
    const q: QueryResult<string> = { status: 'error', data: undefined, error: new ApiError('unauthenticated'), slow: false, refreshing: false, retry: () => undefined };
    render(<Providers><LoadState q={q} area="users">{(d) => d}</LoadState></Providers>);
    expect(screen.getByText(t('sign_in.session_ended'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('common.retry') })).toBeNull();
  });
});

describe('Q5: a record that does not exist says so, with a way back', () => {
  it.each([
    ['exercise', '/exercises/no_such', <ExerciseEditor key="e" id="no_such" />, 'exercises', '/exercises'],
    ['muscle', '/muscles/no_such', <MuscleEditor key="m" id="no_such" />, 'muscles', '/muscles'],
    ['media', '/media/no_such', <MediaDetail key="d" id="no_such" />, 'media', '/media'],
  ] as const)('%s: not-found text + Back link, no Retry', async (_n, path, ui, area, back) => {
    show(path, ui, 'support');
    expect(await screen.findByText(t(`${area}.not_found`))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t(`${area}.back_to_list`) })).toHaveAttribute('href', back);
    expect(screen.queryByRole('button', { name: t('common.retry') })).toBeNull();
  });
  it('a deleted exercise shows the same', async () => {
    devSignInAs('admin');
    getDb().exercises = getDb().exercises.filter((e) => e.id !== 'face_pull');
    show('/exercises/face_pull', <ExerciseEditor id="face_pull" />);
    expect(await screen.findByText(t('exercises.not_found'))).toBeInTheDocument();
  });
});

describe('Q4: User details for staff accounts', () => {
  it('support viewing the admin: no Suspend, and a note says only an admin can', async () => {
    show('/users/u_022', <UserDetailScreen id="u_022" />, 'support');
    expect(await screen.findByText(t('users.staff_admin_only_note'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('users.suspend') })).toBeNull();
  });
  it('support viewing an app user still has Suspend; the admin viewing support has Suspend', async () => {
    const { unmount } = show('/users/u_002', <UserDetailScreen id="u_002" />, 'support');
    expect(await screen.findByRole('button', { name: t('users.suspend') })).toBeInTheDocument();
    unmount();
    show('/users/u_024', <UserDetailScreen id="u_024" />, 'admin');
    expect(await screen.findByRole('button', { name: t('users.suspend') })).toBeInTheDocument();
  });
});

describe('Q8: Add with nothing picked is an inline error, not a no-op', () => {
  it('Muscle mapping: the pick list says to choose first and takes focus', async () => {
    const u = userEvent.setup();
    show('/mapping/flat_bench_press', <MappingEditor exerciseId="flat_bench_press" />);
    const card = await screen.findByRole('region', { name: t('mapping.primary_label') }, { timeout: 3000 });
    await u.click(within(card).getByRole('button', { name: new RegExp(t('mapping.add_muscle')) }));
    expect(within(card).getByText(t('mapping.pick_first'))).toBeInTheDocument();
    const sel = within(card).getByRole('combobox');
    expect(sel).toHaveFocus();
    expect(sel).toHaveAttribute('aria-invalid', 'true');
    await u.selectOptions(sel, within(sel).getAllByRole('option')[1]);
    expect(within(card).queryByText(t('mapping.pick_first'))).toBeNull();
  });
  it('Mesh mapping: the same for Add mesh', async () => {
    const u = userEvent.setup();
    const onAdd = vi.fn();
    render(<Providers><MeshEditor muscleName="Trapezius" versionLabel="v1" names={[]} available={['trapezius__l']} focusTick={0} onAdd={onAdd} onRemove={() => undefined} /></Providers>);
    await u.click(screen.getByRole('button', { name: t('anatomy.add_mesh') }));
    expect(screen.getByText(t('anatomy.mesh_pick_first'))).toBeInTheDocument();
    expect(screen.getByRole('combobox')).toHaveFocus();
    expect(onAdd).not.toHaveBeenCalled();
  });
});

describe('Q9 / Q10: Review tools', () => {
  const openTools = async (u: ReturnType<typeof userEvent.setup>) => {
    await u.click(screen.getByRole('button', { name: t('shell.review_tools_open') }));
    return screen.getByRole('combobox', { name: t('sidebar.sign_in_as') });
  };
  it('a suspended sample account is marked and refused, with the sign-in message', async () => {
    const u = userEvent.setup();
    devSignInAs('admin');
    user('u_024').status = 'suspended';
    render(<Providers><DevToolbar /></Providers>);
    const sel = await openTools(u);
    const label = t('sidebar.sign_in_as_suspended', { role: t('sidebar.sign_in_as_support') });
    expect(within(sel).getByRole('option', { name: label })).toBeInTheDocument();
    await u.selectOptions(sel, 'support');
    await waitFor(() => expect(toasts()).toContain(t('sign_in.error_suspended')));
    expect(readSession()?.role).toBe('admin');
  });
  it('Escape closes the panel and returns focus to the toggle; so does a click outside', async () => {
    const u = userEvent.setup();
    devSignInAs('admin');
    render(<Providers><button type="button">Outside</button><DevToolbar /></Providers>);
    const sel = await openTools(u);
    sel.focus();
    await u.keyboard('{Escape}');
    expect(screen.queryByRole('combobox', { name: t('sidebar.sign_in_as') })).toBeNull();
    expect(screen.getByRole('button', { name: t('shell.review_tools_open') })).toHaveFocus();
    await openTools(u);
    act(() => { fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside' })); });
    expect(screen.queryByRole('combobox', { name: t('sidebar.sign_in_as') })).toBeNull();
  });
});

describe('Q10: media upload Cancel says nothing was added', () => {
  it('one polite note in the slot', async () => {
    const u = userEvent.setup();
    show('/media/flat_bench_press', <MediaDetail id="flat_bench_press" />);
    const slot = await waitFor(() => { const s = document.querySelector('[data-slot-kind="video"]'); if (!s) throw new Error('slot'); return s as HTMLElement; });
    await u.click(within(slot).getByRole('button', { name: t('common.use_test_file') }));
    await u.click(await within(slot).findByRole('button', { name: t('media.upload_cancel') }));
    const note = await within(slot).findByText(t('media.upload_cancelled'));
    expect(note.closest('[aria-live="polite"]')).not.toBeNull();
    expect(within(slot).getAllByText(t('media.upload_cancelled'))).toHaveLength(1);
  });
});
