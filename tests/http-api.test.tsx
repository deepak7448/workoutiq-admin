/* The http AdminApi in the browser, with NextAuth and fetch mocked: sign-in maps NextAuth's failure to the form's
   copy and stores who + the role (no tokens) for the single can() gate; sign-out ends the NextAuth session; media
   uploads (image: one PUT; video: start -> storage PUT -> complete -> poll); paged lists; and the shared
   Load more (usePages + LoadMore). */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '@/shared/copy';
import { usePages } from '@/shared/hooks/usePages';
import { Providers } from '@/shared/layout/Providers';
import { __setApiForTests, getApi } from '@/shared/lib/api';
import { createHttpApi } from '@/shared/lib/api/http/api';
import { msgText } from '@/shared/lib/api/msg';
import { sessionEndNote } from '@/shared/lib/api/sessionEnd';
import { readSession } from '@/shared/lib/api/sessionStore';
import type { Page } from '@/shared/lib/api/types';
import { can } from '@/shared/lib/rbac';
import { LoadMore } from '@/shared/ui/LoadMore';

const nextAuth = vi.hoisted(() => ({ signIn: vi.fn(), signOut: vi.fn(), getSession: vi.fn() }));
vi.mock('next-auth/react', () => nextAuth);
const storage = vi.hoisted(() => ({ put: vi.fn() }));
vi.mock('@/shared/lib/api/http/client', async (orig) => ({ ...(await orig<object>()), putToStorage: storage.put }));

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const calls = () => fetchMock.mock.calls.map(([url, init]) => `${init.method} ${url}`);
const STAFF = { id: 'u9', name: 'Kabir', email: 'kabir@example.test', role: 'content_editor' as const };

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  Object.values(nextAuth).forEach((f) => f.mockReset());
  storage.put.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe('auth through NextAuth', () => {
  it('field checks first; nothing is sent', async () => {
    await expect(createHttpApi().auth.signIn('', '')).rejects.toMatchObject({ kind: 'validation', fields: { email: expect.anything(), password: expect.anything() } });
    expect(nextAuth.signIn).not.toHaveBeenCalled();
  });
  it.each([
    ['not_staff', 'sign_in.not_staff'],
    ['account_suspended', 'sign_in.error_suspended'],
    ['rate_limited', 'errors.rate_limited'],
    ['invalid_credentials', 'sign_in.error_wrong'],
  ])('%s -> %s', async (code, key) => {
    nextAuth.signIn.mockResolvedValueOnce({ ok: false, error: code, status: 401, url: null });
    await expect(createHttpApi().auth.signIn('a@example.test', 'pw')).rejects.toMatchObject({ msg: { key } });
    expect(readSession()).toBeNull();
  });
  it('signs in with the credentials provider; the role from the backend drives can()', async () => {
    nextAuth.signIn.mockResolvedValueOnce({ ok: true, error: undefined, status: 200, url: null });
    nextAuth.getSession.mockResolvedValueOnce({ user: STAFF, expires: '' });
    const s = await createHttpApi().auth.signIn(' kabir@example.test ', 'pw');
    expect(nextAuth.signIn).toHaveBeenCalledWith('credentials', { email: 'kabir@example.test', password: 'pw', redirect: false });
    expect(s).toEqual({ userId: 'u9', name: 'Kabir', email: 'kabir@example.test', role: 'content_editor' });
    expect(JSON.stringify(localStorage)).not.toMatch(/token/i);
    expect(can(readSession()?.role, 'exercises', 'edit')).toBe(true);
    expect(can(readSession()?.role, 'users', 'view')).toBe(false);
  });
  it('sign-out ends the NextAuth session (which ends the backend one) and the stored session', async () => {
    nextAuth.signIn.mockResolvedValueOnce({ ok: true });
    nextAuth.getSession.mockResolvedValueOnce({ user: STAFF });
    const api = createHttpApi();
    await api.auth.signIn('kabir@example.test', 'pw');
    nextAuth.signOut.mockResolvedValueOnce(undefined);
    await api.auth.signOut();
    expect(nextAuth.signOut).toHaveBeenCalledWith({ redirect: false });
    expect(readSession()).toBeNull();
  });
  it('verify: an app user or a suspended account is not let in', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { id: 'u1', email: 'x@example.test', role: 'user', status: 'active', profile: { full_name: null } }));
    await expect(createHttpApi().auth.verify!()).rejects.toMatchObject({ kind: 'unauthenticated' });
    expect(calls()).toEqual(['GET /api/v1/me']);
  });
});

describe('S8 / S1: an ended session in the browser', () => {
  const signedIn = async () => {
    nextAuth.signIn.mockResolvedValueOnce({ ok: true });
    nextAuth.getSession.mockResolvedValueOnce({ user: STAFF });
    const api = createHttpApi();
    await api.auth.signIn('kabir@example.test', 'pw');
    __setApiForTests(api);
    nextAuth.signOut.mockResolvedValue(undefined);
  };
  afterEach(() => __setApiForTests(null));

  it('the display session lives in sessionStorage, not localStorage', async () => {
    await signedIn();
    expect(sessionStorage.getItem('wiq-admin.session.v1')).toContain('kabir@example.test');
    expect(localStorage.getItem('wiq-admin.session.v1')).toBeNull();
  });
  it('a 401 ends the NextAuth session too (its cookie and the backend sign-in)', async () => {
    await signedIn();
    fetchMock.mockResolvedValueOnce(json(401, { error: { code: 'unauthenticated', message_key: 'errors.unauthenticated' } }));
    await expect(getApi().users.list()).rejects.toMatchObject({ kind: 'unauthenticated' });
    expect(readSession()).toBeNull();
    expect(nextAuth.signOut).toHaveBeenCalledWith({ redirect: false });
    expect(sessionEndNote()).toEqual({ key: 'sign_in.session_ended' });
  });
  it.each([
    ['session_idle', { minutes: 30 }, 'You were signed out after 30 minutes without activity. Sign in again.'],
    ['session_expired', { hours: 12 }, 'You were signed out because staff sign-ins last 12 hours. Sign in again.'],
  ])('%s: the sign-in page says why', async (code, params, text) => {
    await signedIn();
    fetchMock.mockResolvedValueOnce(json(401, { error: { code, message_key: `errors.${code}`, params } }));
    await expect(getApi().dashboard.get()).rejects.toMatchObject({ kind: 'unauthenticated' });
    const note = sessionEndNote();
    expect(note && msgText(note)).toBe(text);
  });
});

describe('lists and writes', () => {
  it('users: one page with the filters, from ENDPOINTS', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { items: [], next_cursor: null, total: 0 }));
    await createHttpApi().users.list({ q: ' diya ', role: 'support', plan: '', cursor: 'c1' });
    expect(calls()).toEqual(['GET /api/v1/admin/users?limit=50&cursor=c1&q=diya&role=support']);
  });
  it('food numbers typed as text are sent as numbers', async () => {
    fetchMock.mockResolvedValueOnce(json(200, {}));
    const food = { id: 'oats', display_name: 'Oats', category: 'grains', diet_tag: 'veg', kcal: '389', protein_g: '17', carbs_g: '66', fat_g: '7', portions: [{ label: 'Bowl', grams: '40' }], source: '' };
    await createHttpApi().foods.update('oats', food as never);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toMatchObject({ kcal: 389, portions: [{ label: 'Bowl', grams: 40 }] });
  });
});

describe('media uploads', () => {
  const image = new File(['x'], 'cover.jpg', { type: 'image/jpeg' });
  const video = new File(['x'], 'demo.mp4', { type: 'video/mp4' });
  const facts = { name: 'f', type: 'x', size_mb: 1 };

  it('image: the file is one PUT; the server names it', async () => {
    fetchMock.mockResolvedValueOnce(json(200, {})).mockResolvedValueOnce(json(200, { exercise_id: 'squat' }));
    const progress: number[] = [];
    await createHttpApi().media.upload('squat', 'image', { file: image, facts }, { onProgress: (p) => progress.push(p) });
    expect(calls()).toEqual(['PUT /api/v1/admin/media/squat/image', 'GET /api/v1/admin/media/squat']);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ body: image, headers: { 'Content-Type': 'image/jpeg' } });
    expect(progress).toEqual([0, 100]);
  });
  it('image refused by the server: the reason becomes the copy', async () => {
    fetchMock.mockResolvedValueOnce(json(422, { error: { code: 'file_type_not_allowed', message_key: 'x', params: {}, fields: {}, details: {} } }));
    await expect(createHttpApi().media.upload('squat', 'image', { file: image, facts })).rejects.toMatchObject({ kind: 'validation', msg: { key: 'media.error_image_type_short' } });
  });
  it('video: start (type and size only) -> storage PUT -> complete -> poll until ready', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fetchMock
      .mockResolvedValueOnce(json(201, { id: 'up1', status: 'awaiting_upload', upload_url: 'https://storage.example.test/put', upload_headers: { 'content-type': 'video/mp4' } }))
      .mockResolvedValueOnce(json(202, { id: 'up1', status: 'pending' }))
      .mockResolvedValueOnce(json(200, { id: 'up1', status: 'ready' }))
      .mockResolvedValueOnce(json(200, { exercise_id: 'squat' }));
    storage.put.mockResolvedValueOnce(undefined);
    const checking = vi.fn();
    await createHttpApi().media.upload('squat', 'video', { file: video, facts }, { onChecking: checking });
    expect(calls()).toEqual([
      'POST /api/v1/admin/media/squat/video/uploads',
      'POST /api/v1/admin/media/uploads/up1/complete',
      'GET /api/v1/admin/media/uploads/up1',
      'GET /api/v1/admin/media/squat',
    ]);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual({ content_type: 'video/mp4', size: video.size });
    expect(storage.put).toHaveBeenCalledWith('https://storage.example.test/put', { 'content-type': 'video/mp4' }, video, expect.anything());
    expect(checking).toHaveBeenCalled();
  });
  it('video rejected after the check: its reason is shown', async () => {
    fetchMock
      .mockResolvedValueOnce(json(201, { id: 'up2', status: 'awaiting_upload', upload_url: 'https://storage.example.test/put', upload_headers: {} }))
      .mockResolvedValueOnce(json(202, { id: 'up2', status: 'rejected', reason: 'video_too_long' }));
    storage.put.mockResolvedValueOnce(undefined);
    await expect(createHttpApi().media.upload('squat', 'video', { file: video, facts })).rejects.toMatchObject({ msg: { key: 'media.error_video_too_long_short' } });
  });
  it('a check that never ends stops polling after 10 minutes and fails (polls would keep the idle timer alive)', async () => {
    vi.useFakeTimers();
    fetchMock
      .mockResolvedValueOnce(json(201, { id: 'up3', status: 'awaiting_upload', upload_url: 'https://storage.example.test/put', upload_headers: {} }))
      .mockResolvedValueOnce(json(202, { id: 'up3', status: 'pending' }))
      .mockImplementation(async () => json(200, { id: 'up3', status: 'pending' }));
    storage.put.mockResolvedValueOnce(undefined);
    const done = createHttpApi().media.upload('squat', 'video', { file: video, facts }).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(10 * 60_000 + 2000);
    expect(await done).toMatchObject({ kind: 'validation', msg: { key: 'errors.upload_failed' } });
    const polls = fetchMock.mock.calls.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchMock.mock.calls.length).toBe(polls);
  });
});

describe('Load more (usePages + LoadMore)', () => {
  function List({ first, more }: { first: Page<string>; more: (c: string, s: AbortSignal) => Promise<Page<string>> }) {
    const pages = usePages(first, more);
    return <><ul>{pages.items.map((x) => <li key={x}>{x}</li>)}</ul><LoadMore pages={pages} /></>;
  }
  it('appends the next page, then hides when the server has no more', async () => {
    const user = userEvent.setup();
    const more = vi.fn(async () => ({ items: ['c'], next_cursor: null, total: 3 }));
    render(<Providers><List first={{ items: ['a', 'b'], next_cursor: 'p2', total: 3 }} more={more} /></Providers>);
    expect(screen.getByText(t('pagination.loaded', { n: 2, total: 3 }))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t('pagination.load_more') }));
    expect(await screen.findByText('c')).toBeInTheDocument();
    expect(more).toHaveBeenCalledWith('p2', expect.any(AbortSignal));
    expect(screen.queryByRole('button', { name: t('pagination.load_more') })).toBeNull();
  });
});
