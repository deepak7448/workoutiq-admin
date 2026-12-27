/* Staff sign-in with NextAuth (v4, Credentials provider, JWT sessions) against the backend's admin login.
   - The backend stays the only source of truth for staff, roles and passwords: authorize() calls
     POST /auth/admin/login, which answers the staff member's Session and sets the backend's cookies. We keep the
     access and refresh tokens from those cookies inside NextAuth's encrypted, httpOnly session cookie (JWE); the
     browser never sees them. The admin sign-in is in the token itself (`cli: admin`), so they work as Bearer tokens.
   - Every admin API call goes through src/app/api/v1/[...path]/route.ts, which adds the token and refreshes it.
   - Sign-out (NextAuth) also ends the backend sign-in (POST /auth/logout). */
import type { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import type { JWT } from 'next-auth/jwt';
import type { StaffRole } from '@/shared/types/data';
import { ENDPOINTS } from '@/shared/lib/api/endpoints';
import { SESSION_MAX_AGE_S, type SessionEnd } from '@/shared/lib/api/sessionLimits';
import { readEnv } from './env';

export { SESSION_MAX_AGE_S };

const ACCESS_COOKIE = '__Host-wiq_at';
const REFRESH_COOKIE = 'wiq_rt';
/* The staff session ends at the backend's `expires_at` from the sign-in (7 days), kept in the
   token as expiresAt; a token from before that field ends SESSION_MAX_AGE_S after signing in. sessionEndReason is
   the one check, used here, in the forwarder and in the page gate. The backend's limits for an admin sign-in (refresh token 7 days after sign-in,
   ADMIN_REFRESH_TOKEN_TTL_HOURS) are a backstop, not something these rely on. */
/** Refresh this long before the access token runs out, so a call never starts with a dying token. */
const REFRESH_EARLY_MS = 30_000;
const TIMEOUT_MS = 20_000;

export interface BackendTokens { accessToken: string; refreshToken: string; accessExpires: number }
export interface StaffUser { id: string; name: string; email: string; role: StaffRole }

declare module 'next-auth' {
  interface User extends StaffUser { tokens: BackendTokens; expiresAt?: number }
  interface Session { user: StaffUser }
}
declare module 'next-auth/jwt' {
  /** Epoch seconds. expiresAt: when the backend ends this sign-in (absent in tokens from before it was kept). */
  interface JWT { user?: StaffUser; tokens?: BackendTokens; signedInAt?: number; expiresAt?: number }
}

export const nowS = () => Math.floor(Date.now() / 1000);

/** When the session ends (epoch seconds): the backend's end, else SESSION_MAX_AGE_S after signing in; 0 (already
    ended) for a token with neither. */
export function sessionEndsAt(token: JWT): number {
  if (token.expiresAt) return token.expiresAt;
  return token.signedInAt ? token.signedInAt + SESSION_MAX_AGE_S : 0;
}

/** Why a session may no longer be used (the error code the browser gets), or null while it may. */
export function sessionEndReason(token: JWT, now = nowS()): SessionEnd | null {
  return now >= sessionEndsAt(token) ? 'session_expired' : null;
}

/** Why a sign-in failed; NextAuth hands the Error's message back to signIn() on the page. */
export type SignInFailure = 'invalid_credentials' | 'not_staff' | 'account_suspended' | 'validation_failed' | 'rate_limited' | 'offline' | 'server';
const KNOWN_FAILURES: readonly string[] = ['invalid_credentials', 'not_staff', 'account_suspended', 'validation_failed', 'rate_limited'];

/** A call to the backend from this server. A network failure throws Error('offline'). Redirects are refused: the API
    never redirects, and following one would resend the body (a refresh token, a password) to another place. */
export async function backendFetch(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${readEnv().apiUrl}${path}`, { ...init, cache: 'no-store', redirect: 'error', signal: init.signal ?? AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    if (init.signal?.aborted) throw e;
    throw new Error('offline' satisfies SignInFailure);
  }
}

const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

/** `name=value; Max-Age=900; …` lines -> {name: {value, maxAge}}. */
function readCookies(lines: string[]): Record<string, { value: string; maxAge: number }> {
  const out: Record<string, { value: string; maxAge: number }> = {};
  for (const line of lines) {
    const [pair, ...attrs] = line.split(';');
    const eq = pair.indexOf('=');
    const maxAge = attrs.map((a) => a.trim().split('=')).find(([k]) => k.toLowerCase() === 'max-age')?.[1];
    out[pair.slice(0, eq).trim()] = { value: pair.slice(eq + 1).trim(), maxAge: Number(maxAge ?? 0) };
  }
  return out;
}

/** The admin login's answer: the staff member and when the sign-in ends (ISO 8601 UTC). */
interface AdminLoginSession { user_id: string; email: string; name: string; role: StaffRole; expires_at?: string }

/** "2027-01-25T10:00:00Z" -> epoch seconds; undefined when missing or not a date (the 7 day rule then applies). */
function epochSeconds(iso: string | undefined): number | undefined {
  const ms = Date.parse(iso ?? '');
  return Number.isNaN(ms) ? undefined : Math.floor(ms / 1000);
}

/** POST /auth/admin/login. Throws Error(SignInFailure). */
export async function backendLogin(email: string, password: string): Promise<{ user: StaffUser; tokens: BackendTokens; expiresAt?: number }> {
  const res = await backendFetch(ENDPOINTS.auth.signIn, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ email, password }) });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { code?: string } } | null;
    const code = body?.error?.code ?? '';
    throw new Error(KNOWN_FAILURES.includes(code) ? code : 'server');
  }
  const s = (await res.json()) as AdminLoginSession;
  const cookies = readCookies(res.headers.getSetCookie());
  const access = cookies[ACCESS_COOKIE];
  const refresh = cookies[REFRESH_COOKIE];
  if (!access?.value || !refresh?.value) throw new Error('server' satisfies SignInFailure);
  return {
    user: { id: s.user_id, email: s.email, name: s.name, role: s.role },
    tokens: { accessToken: access.value, refreshToken: refresh.value, accessExpires: Date.now() + access.maxAge * 1000 },
    expiresAt: epochSeconds(s.expires_at),
  };
}

const refreshes = new Map<string, Promise<BackendTokens | null>>();

/** POST /auth/refresh with the refresh token in the body -> a new pair (the sign-in's `cli: admin` is kept). One
    refresh per refresh token: concurrent callers share it. null = the sign-in is over (401). Throws when the
    backend can't be reached or fails, so a passing outage doesn't sign anyone out. */
export function refreshTokens(refreshToken: string): Promise<BackendTokens | null> {
  const running = refreshes.get(refreshToken);
  if (running) return running;
  const p = (async () => {
    const res = await backendFetch(ENDPOINTS.auth.refresh, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ refresh_token: refreshToken }) });
    if (res.status === 401) return null;
    if (!res.ok) throw new Error('server');
    const t = (await res.json()) as { access_token: string; refresh_token: string; access_expires_in: number };
    return { accessToken: t.access_token, refreshToken: t.refresh_token, accessExpires: Date.now() + t.access_expires_in * 1000 };
  })();
  refreshes.set(refreshToken, p);
  // The result is kept until the new access token expires: a call that still carries the old cookie (in flight,
  // or its answer lost to an aborted request) gets the same new pair instead of sending a used refresh token, which
  // the backend treats as theft once its 15 s grace is over.
  p.then(
    (next) => setTimeout(() => refreshes.delete(refreshToken), next ? next.accessExpires - Date.now() : 0),
    () => refreshes.delete(refreshToken),
  );
  return p;
}

/** The pair to store for these tokens: the new one when another call already refreshed them, so a slower answer
    never writes a used refresh token back into the session cookie. */
export async function latestTokens(t: BackendTokens): Promise<BackendTokens> {
  return (await refreshes.get(t.refreshToken)?.catch(() => null)) ?? t;
}

export const needsRefresh = (t: BackendTokens, now = Date.now()) => t.accessExpires - REFRESH_EARLY_MS <= now;

/** POST /auth/logout: ends this sign-in on the backend. Best effort (the session cookie is cleared anyway). The
    backend finds the sign-in from the access token's `fam` claim and accepts an expired one, so this works after
    the 7 day limit too. */
export async function backendLogout(tokens: BackendTokens | undefined): Promise<void> {
  if (!tokens) return;
  await backendFetch(ENDPOINTS.auth.signOut, { method: 'POST', headers: { Authorization: `Bearer ${tokens.accessToken}` } }).catch(() => undefined);
}

/** NextAuth's default logger prints error metadata, which can hold tokens or emails: log the code only. */
function logCode(code: string) {
  // eslint-disable-next-line no-console -- a fixed NextAuth code (e.g. JWT_SESSION_ERROR), never personal data
  console.error(`[next-auth] ${code}`);
}

export function authOptions(): NextAuthOptions {
  return {
    secret: readEnv().authSecret,
    session: { strategy: 'jwt', maxAge: SESSION_MAX_AGE_S },
    logger: { error: logCode, warn: logCode, debug: () => undefined },
    pages: { signIn: '/sign-in', error: '/sign-in' },
    providers: [
      CredentialsProvider({
        name: 'workoutIQ staff',
        credentials: { email: { type: 'email' }, password: { type: 'password' } },
        async authorize(credentials) {
          const email = credentials?.email?.trim() ?? '';
          const password = credentials?.password ?? '';
          if (!email || !password) throw new Error('validation_failed' satisfies SignInFailure);
          const { user, tokens, expiresAt } = await backendLogin(email, password);
          return { ...user, tokens, expiresAt };
        },
      }),
    ],
    callbacks: {
      async jwt({ token, user }): Promise<JWT> {
        const now = nowS();
        if (user) return { ...token, user: { id: user.id, name: user.name ?? '', email: user.email ?? '', role: user.role }, tokens: user.tokens, signedInAt: now, expiresAt: user.expiresAt };
        // Throwing here makes NextAuth answer no session and clear the cookie.
        if (sessionEndReason(token, now)) {
          await backendLogout(token.tokens);
          throw new Error('session_ended');
        }
        return token;
      },
      // what the browser can read: who is signed in and their role, never the backend tokens
      session({ session, token }) {
        if (token.user) session.user = token.user;
        return session;
      },
    },
    events: {
      async signOut({ token }) { await backendLogout(token.tokens); },
    },
  };
}
