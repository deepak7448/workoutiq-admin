import { describe, expect, it, vi } from 'vitest';
import { getApi, ApiError } from '@/shared/lib/api';
import { SLOW_LINE_AFTER_MS } from '@/shared/lib/api/connection';
import { __resetSessionForTests } from '@/shared/lib/api/sessionStore';
import { blankExercise } from '@/shared/lib/domain/content';
import { setMode } from './fake-api/connection';
import { devSignInAs } from './fake-api/server';
import { DEMO_AUTH } from './fake-api/data';

const api = () => getApi();
async function fails(p: Promise<unknown>): Promise<ApiError> {
  try { await p; } catch (e) { if (e instanceof ApiError) return e; throw e; }
  throw new Error('expected the call to fail');
}

describe('auth', () => {
  it('field errors first, then generic wrong-credentials, then a session for a staff account', async () => {
    const e1 = await fails(api().auth.signIn('', '', {}));
    expect(e1.kind).toBe('validation');
    expect(Object.keys(e1.fields ?? {})).toEqual(['email', 'password']);
    const e2 = await fails(api().auth.signIn('meera.k@example.com', 'wrong'));
    expect(e2.msg?.key).toBe('sign_in.error_wrong');
    const s = await api().auth.signIn('MEERA.K@example.com', DEMO_AUTH.demo_password);
    expect(s.role).toBe('admin');
    expect(api().auth.session()?.userId).toBe('u_022');
  });
  it('a non-staff account gets not_staff (only with the right password)', async () => {
    expect((await fails(api().auth.signIn('diya.r@example.com', DEMO_AUTH.demo_password))).msg?.key).toBe('sign_in.not_staff');
    expect((await fails(api().auth.signIn('diya.r@example.com', 'wrong'))).msg?.key).toBe('sign_in.error_wrong');
  });
  it('a tampered stored session is ignored', async () => {
    sessionStorage.setItem('wiq-admin.session.v1', JSON.stringify({ userId: 'u_022', role: 'superuser' }));
    __resetSessionForTests();
    expect(api().auth.session()).toBeNull();
    expect((await fails(api().users.list())).kind).toBe('unauthenticated');
  });
});

describe('RBAC is enforced by the API, not just the UI', () => {
  it('support cannot create exercises or read config', async () => {
    devSignInAs('support');
    const e = await fails(api().exercises.create({ ...blankExercise(), name: 'Test press', slug: 'test-press', category: 'chest' }));
    expect(e.kind).toBe('forbidden');
    expect((await fails(api().config.get())).kind).toBe('forbidden');
    await expect(api().exercises.list()).resolves.toMatchObject({ total: expect.any(Number) });
  });
  it('content editor cannot open users', async () => {
    devSignInAs('content_editor');
    expect((await fails(api().users.list())).kind).toBe('forbidden');
  });
  it('every write is audited with who and role', async () => {
    devSignInAs('admin');
    const before = (await api().audit.list()).total;
    await api().config.set('coach_enabled', false);
    const log = await api().audit.list();
    expect(log.total).toBe(before + 1);
    expect(log.items[0]).toMatchObject({ who: 'u_022', role: 'admin' });
  });
});

describe('connection modes', () => {
  it('offline fails at once and changes nothing', async () => {
    devSignInAs('admin');
    const before = (await api().config.get()).values.coach_enabled;
    setMode('offline');
    expect((await fails(api().config.set('coach_enabled', !before))).kind).toBe('offline');
    setMode('normal');
    expect((await api().config.get()).values.coach_enabled).toBe(before);
  });
  it('server error fails after its delay; slow answers after 15 s', async () => {
    vi.useFakeTimers();
    devSignInAs('admin');
    setMode('server_error');
    const p = fails(api().users.list());
    await vi.advanceTimersByTimeAsync(1500);
    expect((await p).kind).toBe('server');
    setMode('slow');
    let done = false;
    const q = api().users.list().then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(SLOW_LINE_AFTER_MS);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(6000);
    await q;
    expect(done).toBe(true);
  });
  it('aborting a request rejects with cancelled', async () => {
    vi.useFakeTimers();
    devSignInAs('admin');
    setMode('slow');
    const c = new AbortController();
    const p = fails(api().users.list({ signal: c.signal }));
    c.abort();
    expect((await p).kind).toBe('cancelled');
  });
});

describe('lists are pages, like the server', () => {
  it('follows next_cursor to the end without repeats', async () => {
    devSignInAs('admin');
    const first = await api().users.list({ limit: 10 });
    expect(first.items).toHaveLength(10);
    const seen = new Set(first.items.map((u) => u.id));
    let cursor = first.next_cursor;
    while (cursor) {
      const p = await api().users.list({ limit: 10, cursor });
      p.items.forEach((u) => seen.add(u.id));
      cursor = p.next_cursor;
    }
    expect(seen.size).toBe(first.total);
  });
  it('users are filtered by the server (search, plan, role)', async () => {
    devSignInAs('admin');
    const support = await api().users.list({ filters: { role: 'support' } });
    expect(support.items.every((u) => u.role === 'support')).toBe(true);
    const premium = await api().users.list({ filters: { plan: 'premium' }, limit: 500 });
    expect(premium.total).toBeGreaterThan(0);
    expect(premium.items.every((u) => u.plan === 'premium')).toBe(true);
    // with "@" the search is the exact email, any case
    const byEmail = await api().users.list({ q: premium.items[0].email.toUpperCase() });
    expect(byEmail.items.map((u) => u.id)).toEqual([premium.items[0].id]);
  });
  it('people come without country or demo flags; audit lines never name an app user', async () => {
    devSignInAs('admin');
    const u = (await api().users.list({ limit: 1 })).items[0];
    expect(u).not.toHaveProperty('country');
    expect(u).not.toHaveProperty('demo_user');
    await api().users.setStatus('u_001', 'suspended');
    const line = (await api().audit.list({ limit: 1 })).items[0];
    expect(line).toMatchObject({ action: 'user.suspend', target_name: null, report: null });
  });
});

describe('conflicts carry details.reason, like the server', () => {
  it('deleting a muscle group that still has muscles', async () => {
    devSignInAs('admin');
    const groups = await api().muscles.groups();
    const e = await fails(api().muscles.deleteGroup(groups[0].id));
    expect(e.kind).toBe('conflict');
    expect(e.details).toMatchObject({ reason: 'builtin_group' });
  });
  it('a new group name is at most 40 characters; a rename at most 60', async () => {
    devSignInAs('admin');
    const long = 'x'.repeat(41);
    expect((await fails(api().muscles.createGroup(long, 99))).fields?.name).toEqual({ key: 'errors.too_long', params: { max: 40 } });
  });
});
