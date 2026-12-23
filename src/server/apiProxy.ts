/* The browser's way to the backend (src/app/api/v1/[...path]/route.ts): same origin, so no CORS and no
   third-party cookies. For each call:
   - only the admin's own routes pass (/admin/*, GET /me), each path segment from a short safe alphabet; everything
     else is 404 (sign-in and sign-out are NextAuth's);
   - only this admin's own pages may call it (CSRF): a browser's Sec-Fetch-Site must say same-origin on every call,
     and a write must also carry this admin's Origin (OWASP "verify origin"; the session cookie is SameSite=Lax);
   - the session must be in its limits (auth.ts: 30 minutes idle, 12 hours in all); an ended one is refused,
     its cookie cleared and its backend sign-in ended;
   - the staff member's backend token comes from the NextAuth session cookie and goes as `Authorization: Bearer`;
   - a token about to expire is refreshed first (one refresh shared by concurrent calls), and a 401 refreshes once and
     repeats the call; new tokens and `lastSeen` are written back into the session cookie.
   - bodies are capped (MAX_BODY_BYTES) and every call has a time limit. */
import { encode, getToken, type JWT } from 'next-auth/jwt';
import { NextResponse, type NextRequest } from 'next/server';
import type { CopyParams } from '@/shared/copy';
import { ENDPOINTS } from '@/shared/lib/api/endpoints';
import { sessionEndMsg } from '@/shared/lib/api/sessionLimits';
import { readEnv, type AdminEnv } from './env';
import {
  backendFetch, backendLogout, latestTokens, needsRefresh, nowS, refreshTokens, sessionEndReason,
  SESSION_MAX_AGE_S, type BackendTokens,
} from './auth';

const SAFE_METHODS = new Set(['GET', 'HEAD']);
/** Request headers passed on to the backend (cookies and the browser's own headers stay here). */
const PASS_HEADERS = ['accept', 'accept-language', 'content-type', 'if-none-match'];
/** Response headers passed back. */
const RETURN_HEADERS = ['content-type', 'etag', 'retry-after', 'x-request-id'];
/** The image limit is 5 MB; videos go straight to storage, never through here. */
export const MAX_BODY_BYTES = 6 * 1024 * 1024;
const FORWARD_TIMEOUT_MS = 30_000;
/** `lastSeen` is written back at most this often (a new cookie on every call buys nothing for a 30 minute limit). */
const LAST_SEEN_STEP_S = 60;
/** The cookie outlives the 12 hour limit by this much, only so a call just after it is told why it was refused. */
const ENDED_NOTICE_S = 30 * 60;
/** One path segment after decoding: ids are UUIDs or slugs. No '/', '\', '%' or control characters, so an encoded
    separator can never turn into a path the backend (or a proxy in front of it) reads differently. */
const SEGMENT_RX = /^[A-Za-z0-9._~-]{1,200}$/;

/** The backend path for these decoded segments, or null when it isn't one the admin may call. */
function apiPath(segments: string[], method: string): string | null {
  if (!segments.every((x) => SEGMENT_RX.test(x) && x !== '.' && x !== '..')) return null;
  const path = `/${segments.join('/')}`;
  if (path === ENDPOINTS.auth.me) return method === 'GET' ? path : null;
  return path.startsWith(`${ENDPOINTS.adminRoot}/`) ? path : null;
}

/** CSRF: the call comes from this admin's own pages. */
function fromOwnPages(req: NextRequest, env: AdminEnv): boolean {
  const site = req.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return false;
  return SAFE_METHODS.has(req.method) || req.headers.get('origin') === new URL(env.authUrl).origin;
}

function sessionCookie() {
  const secure = readEnv().authUrl.startsWith('https://');
  return { name: secure ? '__Secure-next-auth.session-token' : 'next-auth.session-token', secure };
}

/** The server's error envelope (API.md §2), for answers made here. */
function errorResponse(status: number, code: string, params: CopyParams = {}): NextResponse {
  return NextResponse.json({ error: { code, message_key: `errors.${code}`, params, fields: {}, details: {} } }, { status });
}

/** The request body, or null when it is over MAX_BODY_BYTES. Reading stops at the cap whatever Content-Length says. */
async function readBody(req: NextRequest): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return null;
  if (!req.body) return new Uint8Array();
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    size += r.value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(r.value);
  }
  const body = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { body.set(c, at); at += c.byteLength; }
  return body;
}

async function forward(req: NextRequest, path: string, tokens: BackendTokens, body: Uint8Array<ArrayBuffer> | undefined): Promise<Response> {
  const headers: Record<string, string> = { Authorization: `Bearer ${tokens.accessToken}` };
  for (const h of PASS_HEADERS) {
    const v = req.headers.get(h);
    if (v) headers[h] = v;
  }
  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(FORWARD_TIMEOUT_MS)]);
  return backendFetch(`${path}${req.nextUrl.search}`, { method: req.method, headers, body, signal });
}

export async function proxyToApi(req: NextRequest, segments: string[]): Promise<Response> {
  const env = readEnv();
  const path = apiPath(segments, req.method);
  if (!path) return errorResponse(404, 'not_found');
  if (!fromOwnPages(req, env)) return errorResponse(403, 'csrf_failed');

  const cookie = sessionCookie();
  const token: JWT | null = await getToken({ req, secret: env.authSecret, cookieName: cookie.name, secureCookie: cookie.secure });
  if (!token?.tokens) return errorResponse(401, 'unauthenticated');
  const now = nowS();
  const ended = sessionEndReason(token, now);
  if (ended) {
    await backendLogout(token.tokens);
    const out = errorResponse(401, ended, sessionEndMsg(ended).params);
    out.cookies.set(cookie.name, '', { httpOnly: true, sameSite: 'lax', path: '/', secure: cookie.secure, maxAge: 0 });
    return out;
  }

  let tokens = token.tokens;
  let refreshed = false;
  const refresh = async (): Promise<boolean> => {
    const next = await refreshTokens(tokens.refreshToken);
    if (!next) return false;
    tokens = next;
    refreshed = true;
    return true;
  };
  // Every answer (errors and aborted calls too, so a refreshed pair is never lost) carries the cookie back when the
  // tokens changed or lastSeen is due. Its life never runs past the 12 hour limit (plus the notice time).
  const withSession = async (out: NextResponse): Promise<NextResponse> => {
    if (!refreshed && now - (token.lastSeen ?? 0) < LAST_SEEN_STEP_S) return out;
    const maxAge = (token.signedInAt ?? now) + SESSION_MAX_AGE_S + ENDED_NOTICE_S - now;
    const value = await encode({ token: { ...token, tokens: await latestTokens(tokens), lastSeen: now }, secret: env.authSecret, maxAge });
    out.cookies.set(cookie.name, value, { httpOnly: true, sameSite: 'lax', path: '/', secure: cookie.secure, maxAge });
    return out;
  };

  try {
    let body: Uint8Array<ArrayBuffer> | undefined;
    if (!SAFE_METHODS.has(req.method)) {
      const read = await readBody(req);
      if (!read) return errorResponse(413, 'payload_too_large');
      body = read;
    }
    if (needsRefresh(tokens) && !(await refresh())) return errorResponse(401, 'unauthenticated');
    let res = await forward(req, path, tokens, body);
    if (res.status === 401 && !refreshed && (await refresh())) res = await forward(req, path, tokens, body);

    const out = new NextResponse(res.status === 204 ? null : res.body, { status: res.status });
    for (const h of RETURN_HEADERS) {
      const v = res.headers.get(h);
      if (v) out.headers.set(h, v);
    }
    out.headers.set('Cache-Control', 'no-store');
    return await withSession(out);
  } catch (e) {
    if (req.signal.aborted) return withSession(errorResponse(499, 'cancelled'));
    return withSession(errorResponse(e instanceof Error && e.message === 'offline' ? 502 : 503, 'unavailable'));
  }
}
