/* The one place an ended session is handled. Any API call (read or action) that answers `unauthenticated` (an
   HTTP 401 from the server) ends the session here: the stored session is cleared, listeners forget
   the signed-in data (the query cache drops on the cleared session; the API client also signs NextAuth out), and the next Sign-in page says why. The shell sees no session and goes to /sign-in?next=<this page>. */
import type { Msg } from './errors';
import { readSession, writeSession } from './sessionStore';

const DEFAULT_NOTE: Msg = { key: 'sign_in.session_ended' };
let note: Msg | null = null;
const hooks = new Set<() => void>();

/** Called by the API wrapper on `unauthenticated`, with the server's reason when it gave one (idle, 12 hour limit).
    A no-op when nobody was signed in (nothing "ended"). */
export function endSession(reason?: Msg) {
  if (!readSession()) return;
  note = reason ?? DEFAULT_NOTE;
  writeSession(null);
  hooks.forEach((h) => h());
}

/** Sign-in page: why the last session ended (rather than the user signing out), or null. */
export const sessionEndNote = (): Msg | null => note;
/** The notice was shown (or a new session started): don't show it again. */
export function ackSessionEnded() { note = null; }

export function onSessionEnd(h: () => void): () => void {
  hooks.add(h);
  return () => hooks.delete(h);
}
