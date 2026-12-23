/* The one way screens reach data: getApi() (typed AdminApi, types.ts) over the FastAPI admin endpoints (./http,
   signed in with NextAuth). The client loads on the first call (dynamic import), not with the app shell; the session
   reads (auth.session / auth.subscribe) are synchronous and need only browser storage (the staff member's name and
   role, no tokens). */
import { isApiError } from './errors';
import { readSession, subscribeSession } from './sessionStore';
import { endSession } from './sessionEnd';
import type { AdminApi } from './types';

export type { AdminApi } from './types';
export * from './errors';

type Fn = (...args: unknown[]) => unknown;
type Loose = Record<string, Fn & Record<string, Fn>>;

let impl: Promise<AdminApi> | null = null;
let override: AdminApi | null = null;
const load = (): Promise<AdminApi> => {
  if (override) return Promise.resolve(override);
  impl ??= import('./http/api').then((m) => m.createHttpApi());
  return impl;
};

/* Every call is forwarded to the loaded implementation: api.users.list(o) -> (await load()).users.list(o).
   `lookups` is a function at the top level, so each namespace stub is callable too. */
const SYNC_AUTH = { session: readSession, subscribe: subscribeSession } as const;
/** The server ended the session by its time limits (src/server/auth.ts); the sign-in page shows its sentence. */
const TIME_LIMIT_CODES = new Set(['session_idle', 'session_expired']);
/** Every call's failure passes here: `unauthenticated` (except from Sign in / Sign out themselves) ends the session. */
function watch(name: string, method: string, out: unknown): unknown {
  if ((name === 'auth' && (method === 'signIn' || method === 'signOut')) || !(out instanceof Promise)) return out;
  return out.catch((e: unknown) => {
    if (isApiError(e) && e.kind === 'unauthenticated') endSession(TIME_LIMIT_CODES.has(e.code ?? '') ? e.msg : undefined);
    throw e;
  });
}
const namespaces = new Map<string, unknown>();
function ns(name: string): unknown {
  let p = namespaces.get(name);
  if (p) return p;
  const call = (...args: unknown[]) => watch(name, '', load().then((api) => (api as unknown as Loose)[name](...args)));
  p = new Proxy(call, {
    get(_, method: string) {
      if (override) {
        const fn = (override as unknown as Loose)[name][method];
        return typeof fn === 'function' ? (...args: unknown[]) => watch(name, method, fn(...args)) : fn;
      }
      if (name === 'auth' && (method === 'session' || method === 'subscribe')) return SYNC_AUTH[method];
      return (...args: unknown[]) => watch(name, method, load().then((api) => (api as unknown as Loose)[name][method](...args)));
    },
  });
  namespaces.set(name, p);
  return p;
}
const lazyApi = new Proxy({} as AdminApi, { get: (_, name: string) => ns(name) });

export function getApi(): AdminApi {
  return lazyApi;
}

/** Tests: swap the implementation (the test-only fake backend in tests/fake-api, or a stub that rejects). */
export function __setApiForTests(next: AdminApi | null) {
  override = next;
}
