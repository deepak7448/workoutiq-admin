/* QA round (screens): ended session -> Sign in with the page kept in ?next and a notice (Q3, Q10), shared not-found
   state (Q5), staff accounts in User details (Q4), a picker adds only a picked muscle (Q8), media upload Cancel says so
   (Q10). The 3D preview is stubbed. */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SignInForm } from '@/features/auth/components/SignInForm';
import { DashboardScreen } from '@/features/dashboard/components/DashboardScreen';
import { ExerciseEditor } from '@/features/exercises/components/ExerciseEditor';
import { MappingEditor } from '@/features/mapping/components/MappingEditor';
import { MediaDetail } from '@/features/media/components/MediaDetail';
import { MuscleEditor } from '@/features/muscles/components/MuscleEditor';
import { UserDetailScreen } from '@/features/users/components/UserDetailScreen';
import { t } from '@/shared/copy';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { ApiError } from '@/shared/lib/api';
import type { QueryResult } from '@/shared/lib/api/query';
import type { StaffRole } from '@/shared/types/data';
import { LoadState } from '@/shared/ui/States';
import { getDb } from './fake-api/store';
import { devSignInAs, readSession } from './fake-api/server';
import { nav } from './helpers/next';
import { pickOption } from './helpers/picker';
import { chooseFile } from './helpers/upload';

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
    expect(screen.queryByRole('button', { name: t('users.suspend_account') })).toBeNull();
  });
  it('support viewing an app user still has Suspend; the admin viewing support has Suspend', async () => {
    const { unmount } = show('/users/u_002', <UserDetailScreen id="u_002" />, 'support');
    expect(await screen.findByRole('button', { name: t('users.suspend_account') })).toBeInTheDocument();
    unmount();
    show('/users/u_024', <UserDetailScreen id="u_024" />, 'admin');
    expect(await screen.findByRole('button', { name: t('users.suspend_account') })).toBeInTheDocument();
  });
});

describe('Q8: the muscle picker adds only a picked muscle, never typed text', () => {
  it('Muscle mapping: Enter on text with no match adds nothing; a picked muscle becomes a chip', async () => {
    const u = userEvent.setup();
    show('/mapping/flat_bench_press', <MappingEditor exerciseId="flat_bench_press" />);
    const card = await screen.findByRole('region', { name: t('mapping.primary_label') }, { timeout: 3000 });
    const chips = within(card).getByRole('list');
    const before = chips.textContent;
    const box = within(card).getByRole('combobox');
    await u.type(box, 'not a muscle');
    expect(await within(card).findByText(t('common.picker_empty'))).toBeInTheDocument();
    await u.keyboard('{Enter}');
    expect(chips.textContent).toBe(before);
    await pickOption(u, box, 'lateral', 'Deltoid (lateral)');
    expect(chips).toHaveTextContent('Deltoid (lateral)');
    expect(box).toHaveValue('');
  });
});

describe('Q10: media upload Cancel says nothing was added', () => {
  it('one polite note in the slot', async () => {
    const u = userEvent.setup();
    show('/media/flat_bench_press', <MediaDetail id="flat_bench_press" />);
    const slot = await waitFor(() => { const s = document.querySelector('[data-slot-kind="image"]'); if (!s) throw new Error('slot'); return s as HTMLElement; });
    await chooseFile(slot, 'cover.jpg', 'image/jpeg');
    await u.click(await within(slot).findByRole('button', { name: t('media.upload_cancel') }));
    const note = await within(slot).findByText(t('media.upload_cancelled'));
    expect(note.closest('[aria-live="polite"]')).not.toBeNull();
    expect(within(slot).getAllByText(t('media.upload_cancelled'))).toHaveLength(1);
  });
});
