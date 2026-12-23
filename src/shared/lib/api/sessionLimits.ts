/* The staff session limits (security review S1, times approved by the user 2026-12-23), shared by the server (the
   NextAuth callbacks, the /api/v1 forwarder, the page gate in src/proxy.ts) and the sign-in page's note. */
import type { Msg } from './errors';

/** Signed out after this long without an admin call (the forwarder keeps `lastSeen`; session reads don't count). */
export const IDLE_LIMIT_S = 30 * 60;
/** Signed out this long after signing in, however active (`signedInAt`; re-encoding never extends it). */
export const SESSION_MAX_AGE_S = 12 * 3600;

export type SessionEnd = 'session_expired' | 'session_idle';
export const isSessionEnd = (v: string | null): v is SessionEnd => v === 'session_expired' || v === 'session_idle';

/** What the sign-in page says about a session that hit a limit (the forwarder answers the same key and params). */
export function sessionEndMsg(reason: SessionEnd): Msg {
  return reason === 'session_idle'
    ? { key: 'errors.session_idle', params: { minutes: IDLE_LIMIT_S / 60 } }
    : { key: 'errors.session_expired', params: { hours: SESSION_MAX_AGE_S / 3600 } };
}
