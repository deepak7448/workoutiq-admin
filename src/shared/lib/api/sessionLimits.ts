/* The staff session limit: 7 days (security review S1 set 12 h on 2026-12-23; the user chose 1 week on 2026-12-27), shared by the server (the
   NextAuth callbacks, the /api/v1 forwarder, the page gate in src/proxy.ts) and the sign-in page's note. There is no
   idle sign-out: the user removed it on 2026-12-25. */
import type { Msg } from './errors';

/** Signed out this long after signing in, however active (`signedInAt`; re-encoding never extends it). */
export const SESSION_MAX_AGE_S = 7 * 24 * 3600;

export type SessionEnd = 'session_expired';
export const isSessionEnd = (v: string | null): v is SessionEnd => v === 'session_expired';

/** What the sign-in page says about a session that hit the limit (the forwarder answers the same key and params). */
export const SESSION_EXPIRED_MSG: Msg = { key: 'errors.session_expired', params: { hours: SESSION_MAX_AGE_S / 3600 } };
