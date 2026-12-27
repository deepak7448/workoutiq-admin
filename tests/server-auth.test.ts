// @vitest-environment node
/* Server side, against a mocked backend (fetch): NextAuth sign-in through the backend's admin login,
   one shared refresh, sign-out ending the backend sign-in, the same-origin forwarder (allow-list, CSRF origin
   check, Bearer token, refresh + new session cookie), the 7 day session limit (no idle limit), body and time limits,
   the code-only logger and the route guard (proxy.ts). */
import NextAuth from 'next-auth';
import { decode, encode, type JWT } from 'next-auth/jwt';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_BODY_BYTES, proxyToApi } from '@/server/apiProxy';
import { authOptions, backendLogin, backendLogout, nowS, refreshTokens, sessionEndReason, SESSION_MAX_AGE_S, type BackendTokens } from '@/server/auth';
import { proxy } from '@/proxy';

const API = 'https://api.example.test/api/v1';
const ADMIN = 'http://localhost:3000';
const MIN = 60;
const SECRET = 'test-only-secret-'.padEnd(40, 'x');
const COOKIE = 'next-auth.session-token';
const STAFF = { id: 'u1', name: 'Meera K.', email: 'meera@example.test', role: 'admin' as const };

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const backend = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const calls = () => backend.mock.calls.map(([url, init]) => `${init.method} ${url.replace(API, '')}`);

beforeEach(() => {
  vi.stubEnv('WORKOUTIQ_API_URL', API);
  vi.stubEnv('NEXTAUTH_SECRET', SECRET);
  vi.stubEnv('NEXTAUTH_URL', ADMIN);
  backend.mockReset();
  vi.stubGlobal('fetch', backend);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

const tokens = (over: Partial<BackendTokens> = {}): BackendTokens => ({ accessToken: 'at-1', refreshToken: 'rt-1', accessExpires: Date.now() + 600_000, ...over });
/** A signed-in session: by default signed in just now. */
const sessionCookie = async (t: BackendTokens, jwt: Partial<JWT> = {}) =>
  encode({ token: { user: STAFF, tokens: t, signedInAt: nowS(), ...jwt } satisfies JWT, secret: SECRET });
interface ReqInit {
  method?: string; origin?: string; t?: BackendTokens | null; jwt?: Partial<JWT>; body?: BodyInit;
  headers?: Record<string, string>; signal?: AbortSignal;
}
const req = async (path: string, init: ReqInit = {}) => {
  const headers: Record<string, string> = { ...init.headers };
  if (init.origin) headers.origin = init.origin;
  if (init.t !== null) headers.cookie = `${COOKIE}=${await sessionCookie(init.t ?? tokens(), init.jwt)}`;
  return new NextRequest(`${ADMIN}${path}`, { method: init.method ?? 'GET', headers, body: init.body, signal: init.signal, duplex: 'half' } as never);
};
/** The session cookie an answer set, decoded ('' when it was cleared, null when none was set). */
async function cookieSet(res: Response): Promise<JWT | '' | null> {
  const line = res.headers.get('set-cookie');
  if (!line) return null;
  const value = line.slice(COOKIE.length + 1).split(';')[0];
  return value ? decode({ token: value, secret: SECRET }) : '';
}

const segmentsOf = (path: string) => path.split('?')[0].slice(1).split('/');
const run = async (path: string, init?: ReqInit) => proxyToApi(await req(`/api/v1${path}`, init), segmentsOf(path));

describe('sign-in against the backend admin login', () => {
  it('keeps the tokens from the backend cookies; the browser session holds only who and the role', async () => {
    // the backend sets both cookies on one answer (getSetCookie() reads them apart)
    const h = new Headers({ 'content-type': 'application/json' });
    h.append('set-cookie', '__Host-wiq_at=at-1; Max-Age=900; Path=/; HttpOnly; Secure; SameSite=Strict');
    h.append('set-cookie', 'wiq_rt=rt-1; Max-Age=604800; Path=/api/v1/auth; HttpOnly; Secure; SameSite=Strict');
    backend.mockResolvedValueOnce(new Response(JSON.stringify({ user_id: 'u1', email: STAFF.email, name: STAFF.name, role: 'admin' }), { status: 200, headers: h }));
    const { user, tokens: t } = await backendLogin(STAFF.email, 'pw');
    expect(user).toEqual(STAFF);
    expect(t).toMatchObject({ accessToken: 'at-1', refreshToken: 'rt-1' });
    expect(calls()).toEqual(['POST /auth/admin/login']);

    const o = authOptions();
    const jwt = await o.callbacks!.jwt!({ token: {}, user: { ...user, tokens: t }, account: null } as never) as JWT;
    expect(jwt.tokens?.accessToken).toBe('at-1');
    const session = await o.callbacks!.session!({ session: { expires: '' }, token: jwt } as never);
    expect(session).toEqual({ expires: '', user: STAFF });
    expect(JSON.stringify(session)).not.toContain('at-1');
  });
  it.each([
    ['invalid_credentials', 401, 'invalid_credentials'],
    ['not_staff', 403, 'not_staff'],
    ['account_suspended', 403, 'account_suspended'],
    ['rate_limited', 429, 'rate_limited'],
    ['anything_else', 500, 'server'],
  ])('backend %s -> %s', async (code, status, failure) => {
    backend.mockResolvedValueOnce(json(status, { error: { code } }));
    await expect(backendLogin(STAFF.email, 'pw')).rejects.toThrow(failure);
  });
  it('backend unreachable -> offline', async () => {
    backend.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(backendLogin(STAFF.email, 'pw')).rejects.toThrow('offline');
  });
});

describe('refresh', () => {
  it('concurrent callers share one refresh (rotation and reuse detection keep working)', async () => {
    backend.mockResolvedValueOnce(json(200, { access_token: 'at-2', refresh_token: 'rt-2', access_expires_in: 900, token_type: 'bearer' }));
    const [a, b] = await Promise.all([refreshTokens('rt-shared'), refreshTokens('rt-shared')]);
    expect(a).toBe(b);
    expect(a).toMatchObject({ accessToken: 'at-2', refreshToken: 'rt-2' });
    expect(calls()).toEqual(['POST /auth/refresh']);
    expect(JSON.parse(String(backend.mock.calls[0][1].body))).toEqual({ refresh_token: 'rt-shared' });
  });
  it('a 401 ends the sign-in (null); a server error throws (nobody is signed out by an outage)', async () => {
    backend.mockResolvedValueOnce(json(401, { error: { code: 'unauthenticated' } }));
    expect(await refreshTokens('rt-dead')).toBeNull();
    backend.mockResolvedValueOnce(json(503, {}));
    await expect(refreshTokens('rt-busy')).rejects.toThrow('server');
  });
});

describe('sign-out', () => {
  it('ends the backend sign-in with the access token', async () => {
    backend.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await backendLogout(tokens());
    expect(calls()).toEqual(['POST /auth/logout']);
    expect(backend.mock.calls[0][1].headers).toEqual({ Authorization: 'Bearer at-1' });
  });
  it('NextAuth signOut event calls it', async () => {
    backend.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await authOptions().events!.signOut!({ token: { tokens: tokens() }, session: null } as never);
    expect(calls()).toEqual(['POST /auth/logout']);
  });
});

describe('the same-origin forwarder', () => {
  it('passes an admin call with the Bearer token and returns the answer', async () => {
    backend.mockResolvedValueOnce(json(200, { items: [], next_cursor: null, total: 0 }, { 'x-request-id': 'r1' }));
    const res = await run('/admin/users?limit=50');
    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toBe('r1');
    expect(calls()).toEqual(['GET /admin/users?limit=50']);
    expect(backend.mock.calls[0][1].headers).toMatchObject({ Authorization: 'Bearer at-1' });
    expect(res.headers.get('set-cookie')).toBeNull();
  });
  it.each(['/auth/refresh', '/auth/logout', '/subscriptions/me', '/admin/../auth/logout'])('%s is not forwarded (404)', async (path) => {
    expect((await run(path, { method: 'POST', origin: ADMIN })).status).toBe(404);
    expect(backend).not.toHaveBeenCalled();
  });
  it('a write from another origin, or with none, is refused (CSRF)', async () => {
    expect((await run('/admin/foods', { method: 'POST', origin: 'https://evil.example', body: '{}' })).status).toBe(403);
    expect((await run('/admin/foods', { method: 'POST', body: '{}' })).status).toBe(403);
    expect(backend).not.toHaveBeenCalled();
  });
  it('no session -> 401', async () => {
    expect((await run('/admin/users', { t: null })).status).toBe(401);
    expect(backend).not.toHaveBeenCalled();
  });
  it('an expiring token is refreshed first and the new pair goes back in the session cookie', async () => {
    backend
      .mockResolvedValueOnce(json(200, { access_token: 'at-new', refresh_token: 'rt-new', access_expires_in: 900 }))
      .mockResolvedValueOnce(json(200, { ok: true }));
    const res = await run('/admin/lookups', { t: tokens({ refreshToken: 'rt-expiring', accessExpires: Date.now() + 1000 }) });
    expect(res.status).toBe(200);
    expect(calls()).toEqual(['POST /auth/refresh', 'GET /admin/lookups']);
    expect(backend.mock.calls[1][1].headers).toMatchObject({ Authorization: 'Bearer at-new' });
    expect(res.headers.get('set-cookie')).toMatch(new RegExp(`^${COOKIE}=.+HttpOnly`, 'i'));
  });
  it('a 401 from the backend refreshes once and repeats the call', async () => {
    backend
      .mockResolvedValueOnce(json(401, { error: { code: 'unauthenticated' } }))
      .mockResolvedValueOnce(json(200, { access_token: 'at-3', refresh_token: 'rt-3', access_expires_in: 900 }))
      .mockResolvedValueOnce(json(200, { ok: true }));
    const res = await run('/admin/foods/oats', { method: 'PUT', origin: ADMIN, body: '{"a":1}', t: tokens({ refreshToken: 'rt-401' }) });
    expect(res.status).toBe(200);
    expect(calls()).toEqual(['PUT /admin/foods/oats', 'POST /auth/refresh', 'PUT /admin/foods/oats']);
  });
  it('backend unreachable -> 502 in the error envelope', async () => {
    backend.mockRejectedValueOnce(new TypeError('fetch failed'));
    const res = await run('/admin/dashboard');
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ error: { code: 'unavailable' } });
  });
});

describe('S1: staff session limit', () => {
  it('the limit is 7 days, and NextAuth\'s cookie lives as long', () => {
    expect(SESSION_MAX_AGE_S).toBe(7 * 24 * 3600);
    expect(authOptions().session?.maxAge).toBe(SESSION_MAX_AGE_S);
  });
  it('sign-in stamps signedInAt', async () => {
    const jwt = await authOptions().callbacks!.jwt!({ token: {}, user: { ...STAFF, tokens: tokens() }, account: null } as never) as JWT;
    expect(jwt.signedInAt).toBeGreaterThan(nowS() - 5);
  });
  it('a session unused for 2 hours is still signed in (no idle sign-out, user 2026-12-25)', async () => {
    const twoHoursAgo = nowS() - 2 * 3600;
    backend.mockResolvedValueOnce(json(200, { ok: true }));
    const res = await run('/admin/users', { jwt: { signedInAt: twoHoursAgo } });
    expect(res.status).toBe(200);
    expect(calls()).toEqual(['GET /admin/users']);
    const token: JWT = { user: STAFF, tokens: tokens(), signedInAt: twoHoursAgo };
    expect(await authOptions().callbacks!.jwt!({ token } as never)).toEqual(token);
    const page = await proxy(await req('/users', { jwt: { signedInAt: twoHoursAgo } }));
    expect(page.headers.get('x-middleware-next')).toBe('1');
  });
  it('7 days after sign-in: 401 session_expired with the hours, cookie cleared, backend sign-in ended; a token without signedInAt too', async () => {
    backend.mockImplementation(async () => new Response(null, { status: 204 }));
    const old = await run('/admin/users', { jwt: { signedInAt: nowS() - SESSION_MAX_AGE_S } });
    expect(old.status).toBe(401);
    expect(await old.json()).toMatchObject({ error: { code: 'session_expired', message_key: 'errors.session_expired', params: { hours: 168 } } });
    expect(await cookieSet(old)).toBe('');
    expect(old.headers.get('set-cookie')).toMatch(/Max-Age=0/i);
    const legacy = await run('/admin/users', { jwt: { signedInAt: undefined } });
    expect(legacy.status).toBe(401);
    expect(calls()).toEqual(['POST /auth/logout', 'POST /auth/logout']);
  });
  it('a call writes the cookie only after a refresh; it never lives past the 7 day limit plus the notice', async () => {
    backend.mockResolvedValueOnce(json(200, { ok: true }));
    expect(await cookieSet(await run('/admin/users'))).toBeNull();
    const signedInAt = nowS() - 11 * 3600;
    backend
      .mockResolvedValueOnce(json(200, { access_token: 'at-7', refresh_token: 'rt-7', access_expires_in: 900 }))
      .mockResolvedValueOnce(json(200, { ok: true }));
    const res = await run('/admin/users', { t: tokens({ refreshToken: 'rt-limit', accessExpires: Date.now() + 1000 }), jwt: { signedInAt } });
    const jwt = await cookieSet(res);
    expect(jwt && jwt.tokens?.refreshToken).toBe('rt-7');
    expect(jwt && jwt.signedInAt).toBe(signedInAt);
    const maxAge = Number(/Max-Age=(\d+)/i.exec(res.headers.get('set-cookie') ?? '')?.[1]);
    expect(maxAge).toBeLessThanOrEqual(signedInAt + SESSION_MAX_AGE_S + 30 * MIN - nowS());
    expect(maxAge).toBeGreaterThan(0);
  });
  it('a session read (NextAuth jwt callback) keeps a live session unchanged, and refuses an ended one after ending it on the backend', async () => {
    const jwtCb = authOptions().callbacks!.jwt!;
    const fresh: JWT = { user: STAFF, tokens: tokens(), signedInAt: nowS() - 600 };
    expect(await jwtCb({ token: fresh } as never)).toEqual(fresh);
    backend.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(jwtCb({ token: { ...fresh, signedInAt: nowS() - SESSION_MAX_AGE_S } } as never)).rejects.toThrow('session_ended');
    expect(calls()).toEqual(['POST /auth/logout']);
  });
});

describe('Remember me: the session ends at the backend\'s expires_at', () => {
  const DAY = 24 * 3600;
  it('the login\'s expires_at goes into the token as expiresAt (epoch seconds); missing or bad: none', async () => {
    const login = (body: Record<string, unknown>) => {
      const h = new Headers({ 'content-type': 'application/json' });
      h.append('set-cookie', '__Host-wiq_at=at-1; Max-Age=900; Path=/; HttpOnly; Secure; SameSite=Strict');
      h.append('set-cookie', 'wiq_rt=rt-1; Max-Age=604800; Path=/api/v1/auth; HttpOnly; Secure; SameSite=Strict');
      return new Response(JSON.stringify({ user_id: 'u1', email: STAFF.email, name: STAFF.name, role: 'admin', ...body }), { status: 200, headers: h });
    };
    backend.mockResolvedValueOnce(login({ expires_at: '2027-01-25T10:00:00Z' }));
    const r = await backendLogin(STAFF.email, 'pw');
    expect(r.expiresAt).toBe(Date.parse('2027-01-25T10:00:00Z') / 1000);
    const jwt = await authOptions().callbacks!.jwt!({ token: {}, user: { ...r.user, tokens: r.tokens, expiresAt: r.expiresAt }, account: null } as never) as JWT;
    expect(jwt.expiresAt).toBe(r.expiresAt);
    backend.mockResolvedValueOnce(login({ expires_at: 'soon' }));
    expect((await backendLogin(STAFF.email, 'pw')).expiresAt).toBeUndefined();
  });
  it('the backend\'s expiresAt is the end: still signed in past 7 days if it says so (forwarder, page gate, session read); ended once expiresAt passes', async () => {
    const remembered = { signedInAt: nowS() - 8 * DAY, expiresAt: nowS() + 29 * DAY };
    backend.mockResolvedValueOnce(json(200, { ok: true }));
    expect((await run('/admin/users', { jwt: remembered })).status).toBe(200);
    expect((await proxy(await req('/users', { jwt: remembered }))).headers.get('x-middleware-next')).toBe('1');
    const token: JWT = { user: STAFF, tokens: tokens(), ...remembered };
    expect(await authOptions().callbacks!.jwt!({ token } as never)).toEqual(token);

    backend.mockImplementation(async () => new Response(null, { status: 204 }));
    const ended = { signedInAt: nowS() - 30 * DAY, expiresAt: nowS() - 1 };
    expect((await run('/admin/users', { jwt: ended })).status).toBe(401);
    expect((await proxy(await req('/users', { jwt: ended }))).headers.get('location')).toContain('ended=session_expired');
  });
  it('expiresAt (7 days) ends it even when signedInAt alone would not', async () => {
    backend.mockImplementation(async () => new Response(null, { status: 204 }));
    const res = await run('/admin/users', { jwt: { signedInAt: nowS() - 60, expiresAt: nowS() - 1 } });
    expect(res.status).toBe(401);
  });
  it('a token without expiresAt (signed in before it was kept) ends 7 days after signing in', () => {
    const now = nowS();
    expect(sessionEndReason({ signedInAt: now - SESSION_MAX_AGE_S + 3600 }, now)).toBeNull();
    expect(sessionEndReason({ signedInAt: now - SESSION_MAX_AGE_S }, now)).toBe('session_expired');
    expect(sessionEndReason({}, now)).toBe('session_expired');
  });
  it('a refresh keeps the end: same expiresAt, cookie never lives past it plus the notice', async () => {
    const expiresAt = nowS() + 10 * DAY;
    backend
      .mockResolvedValueOnce(json(200, { access_token: 'at-7', refresh_token: 'rt-7', access_expires_in: 900 }))
      .mockResolvedValueOnce(json(200, { ok: true }));
    const res = await run('/admin/users', { t: tokens({ refreshToken: 'rt-r', accessExpires: Date.now() + 1000 }), jwt: { signedInAt: nowS() - 20 * 3600, expiresAt } });
    const jwt = await cookieSet(res);
    expect(jwt && jwt.expiresAt).toBe(expiresAt);
    const maxAge = Number(/Max-Age=(\d+)/i.exec(res.headers.get('set-cookie') ?? '')?.[1]);
    expect(maxAge).toBeGreaterThan(9 * DAY);
    expect(maxAge).toBeLessThanOrEqual(expiresAt + 30 * MIN - nowS());
  });
});

describe('NextAuth clears the cookie of an ended session', () => {
  it('a session read with an expired cookie answers no session and a Set-Cookie with Max-Age=0 (NextAuth itself, not only our callback)', async () => {
    backend.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const expired = await sessionCookie(tokens(), { signedInAt: nowS() - SESSION_MAX_AGE_S });
    const sent: { status?: number; body?: unknown; headers: Record<string, string | string[]> } = { headers: {} };
    // NextAuth's own request handling (the pages-API entry: the App Router one needs a live Next request scope)
    const res = {
      status(n: number) { sent.status = n; return res; },
      getHeader: (k: string) => sent.headers[k],
      setHeader(k: string, v: string | string[]) { sent.headers[k] = v; return res; },
      send(b: unknown) { sent.body = b; },
      json(b: unknown) { sent.body = b; },
      end() {},
    };
    const request = { method: 'GET', query: { nextauth: ['session'] }, cookies: { [COOKIE]: expired }, headers: { host: 'localhost:3000' }, body: {} };
    await (NextAuth as unknown as (q: unknown, r: unknown, o: unknown) => Promise<void>)(request, res, authOptions());
    expect(sent.body).toEqual({});
    const cleared = ([] as string[]).concat(sent.headers['Set-Cookie'] ?? []).find((c) => c.startsWith(`${COOKIE}=`));
    expect(cleared).toMatch(/Max-Age=0/i);
    expect(calls()).toEqual(['POST /auth/logout']);
  });
});

describe('S4: path segments', () => {
  it.each([
    [['admin', 'x/../../me/export']],
    [['admin', 'a\\b']],
    [['admin', 'a%2Fb']],
    [['admin', '..']],
    [['admin', '.']],
    [['admin', 'a\u0001b']],
    [['admin', 'x'.repeat(201)]],
    [['admin', '']],
    [['admin']],
    [['Admin', 'x']],
    [['admin', 'é']],
    [['admin', '\uff41dmin']],
    [['\uff41dmin', 'users']],
  ])('%j is refused (404) before anything is sent', async (segments) => {
    expect((await proxyToApi(await req('/api/v1/admin/x'), segments)).status).toBe(404);
    expect(backend).not.toHaveBeenCalled();
  });
  it('/me is GET only', async () => {
    expect((await run('/me', { method: 'DELETE', origin: ADMIN })).status).toBe(404);
    expect((await run('/me', { method: 'HEAD' })).status).toBe(404);
    expect(backend).not.toHaveBeenCalled();
    backend.mockResolvedValueOnce(json(200, { id: 'u1' }));
    expect((await run('/me')).status).toBe(200);
  });
  it('ids and slugs pass', async () => {
    backend.mockResolvedValueOnce(json(200, {}));
    expect((await run('/admin/users/0b7c2a1e-9f6d-4c3b-8a2e-1d5f6a7b8c9d')).status).toBe(200);
  });
});

describe('S5: body and time limits', () => {
  it('a Content-Length over the cap is refused with 413', async () => {
    const res = await run('/admin/foods', { method: 'POST', origin: ADMIN, body: '{}', headers: { 'content-length': String(MAX_BODY_BYTES + 1) } });
    expect(res.status).toBe(413);
    expect(backend).not.toHaveBeenCalled();
  });
  it('a body with no length stops being read at the cap', async () => {
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(c) { sent += 1 << 20; c.enqueue(new Uint8Array(1 << 20)); }, // endless 1 MB chunks
    });
    const res = await run('/admin/foods/oats/image', { method: 'PUT', origin: ADMIN, body: stream });
    expect(res.status).toBe(413);
    expect(sent).toBeLessThanOrEqual(MAX_BODY_BYTES + 2 * (1 << 20));
    expect(backend).not.toHaveBeenCalled();
  });
  it('a body under the cap is forwarded whole', async () => {
    backend.mockResolvedValueOnce(json(200, {}));
    await run('/admin/foods', { method: 'POST', origin: ADMIN, body: '{"name":"oats"}' });
    expect(new TextDecoder().decode(backend.mock.calls[0][1].body as Uint8Array)).toBe('{"name":"oats"}');
  });
  it('an exercises CSV import (4 MB, raw text/csv body) passes whole with its type', async () => {
    backend.mockResolvedValueOnce(json(200, { token: null }));
    const csv = 'id,name\r\n'.padEnd(4 * 1024 * 1024, 'x');
    const res = await run('/admin/exercises/import', { method: 'POST', origin: ADMIN, body: csv, headers: { 'content-type': 'text/csv' } });
    expect(res.status).toBe(200);
    const [url, init] = backend.mock.calls[0];
    expect(url).toBe(`${API}/admin/exercises/import`);
    expect((init.headers as Record<string, string>)['content-type']).toBe('text/csv');
    expect((init.body as Uint8Array).byteLength).toBe(csv.length);
  });
  it('the exercises CSV export streams back with its type and file name', async () => {
    const body = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode('id,name\r\n')); c.close(); } });
    backend.mockResolvedValueOnce(new Response(body, { status: 200, headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="exercises.csv"' } }));
    const res = await run('/admin/exercises/export.csv?status=draft', { headers: { accept: 'text/csv' } });
    expect(backend.mock.calls[0][0]).toBe(`${API}/admin/exercises/export.csv?status=draft`);
    expect(res.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="exercises.csv"');
    expect(await res.text()).toBe('id,name\r\n');
  });
  it('the forwarded call has its own time limit and still stops when the browser goes', async () => {
    backend.mockResolvedValueOnce(json(200, {}));
    const browser = new AbortController();
    await run('/admin/users', { signal: browser.signal });
    const signal = backend.mock.calls[0][1].signal!;
    expect(signal.aborted).toBe(false);
    browser.abort();
    expect(signal.aborted).toBe(true);
  });
});

describe('S6: Sec-Fetch-Site', () => {
  it.each(['cross-site', 'same-site', 'none'])('%s is refused, reads included', async (site) => {
    expect((await run('/admin/users/u1', { headers: { 'sec-fetch-site': site } })).status).toBe(403);
    expect(backend).not.toHaveBeenCalled();
  });
  it('same-origin (or no header, a non-browser client) passes', async () => {
    backend.mockImplementation(async () => json(200, {}));
    expect((await run('/admin/users/u1', { headers: { 'sec-fetch-site': 'same-origin' } })).status).toBe(200);
    expect((await run('/admin/users/u1')).status).toBe(200);
  });
  it('a write still needs this admin\'s Origin', async () => {
    expect((await run('/admin/foods', { method: 'POST', body: '{}', headers: { 'sec-fetch-site': 'same-origin' } })).status).toBe(403);
  });
});

describe('S7: a refreshed pair is not lost', () => {
  it('the refresh result is reused until the new access token expires (not 30 s)', async () => {
    vi.useFakeTimers();
    backend.mockImplementation(async () => json(200, { access_token: 'at-9', refresh_token: 'rt-9', access_expires_in: 900 }));
    await refreshTokens('rt-keep');
    await vi.advanceTimersByTimeAsync(14 * 60_000);
    await refreshTokens('rt-keep');
    expect(calls()).toEqual(['POST /auth/refresh']);
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    await refreshTokens('rt-keep');
    expect(calls()).toEqual(['POST /auth/refresh', 'POST /auth/refresh']);
  });
  it('a 5xx after a refresh still carries the new pair in the cookie', async () => {
    backend
      .mockResolvedValueOnce(json(200, { access_token: 'at-5', refresh_token: 'rt-5', access_expires_in: 900 }))
      .mockRejectedValueOnce(new TypeError('fetch failed'));
    const res = await run('/admin/lookups', { t: tokens({ refreshToken: 'rt-5xx', accessExpires: Date.now() + 1000 }) });
    expect(res.status).toBe(502);
    expect(await cookieSet(res)).toMatchObject({ tokens: { accessToken: 'at-5', refreshToken: 'rt-5' } });
  });
  it('a slower call that started with the old pair writes the new one, never the used refresh token', async () => {
    backend.mockResolvedValueOnce(json(200, { access_token: 'at-6', refresh_token: 'rt-6', access_expires_in: 900 }));
    await refreshTokens('rt-raced'); // another call refreshed meanwhile
    // this call's old access token is refused, so it refreshes too and gets the shared new pair
    backend
      .mockResolvedValueOnce(json(401, { error: { code: 'unauthenticated' } }))
      .mockResolvedValueOnce(json(200, {}));
    const res = await run('/admin/users', { t: tokens({ refreshToken: 'rt-raced' }) });
    expect(await cookieSet(res)).toMatchObject({ tokens: { refreshToken: 'rt-6' } });
  });
});

describe('S15: NextAuth logger', () => {
  it('logs the code only, never the metadata', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const logger = authOptions().logger!;
    logger.error!('JWT_SESSION_ERROR', { error: new Error('secret meera@example.test'), token: 'at-1' } as never);
    logger.warn!('DEBUG_ENABLED');
    expect(spy.mock.calls).toEqual([['[next-auth] JWT_SESSION_ERROR'], ['[next-auth] DEBUG_ENABLED']]);
    spy.mockRestore();
  });
});

describe('route guard (proxy.ts)', () => {
  it('a page without a session goes to Sign in, keeping the page in ?next', async () => {
    const res = await proxy(await req('/users?q=diya', { t: null }));
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(`${ADMIN}/sign-in?next=%2Fusers%3Fq%3Ddiya`);
  });
  it('a signed-in staff member passes', async () => {
    const res = await proxy(await req('/users'));
    expect(res.headers.get('location')).toBeNull();
    expect(res.headers.get('x-middleware-next')).toBe('1');
  });
  it.each([
    ['past 7 days, however active', { signedInAt: nowS() - SESSION_MAX_AGE_S - 60 }, 'session_expired'],
    ['from before the limits (no signedInAt)', { signedInAt: undefined }, 'session_expired'],
  ])('an ended session (%s) goes to Sign in like none, saying why', async (_, jwt, ended) => {
    const res = await proxy(await req('/users', { jwt }));
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(`${ADMIN}/sign-in?next=%2Fusers&ended=${ended}`);
  });
});
