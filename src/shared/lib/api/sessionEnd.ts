/* The one place an ended session is handled. Any API call (read or action) that answers `unauthenticated` (the
   mock's caller() check today, an HTTP 401 from the FastAPI client later) ends the session here: the stored session
   is cleared, listeners (the query cache) forget the signed-in data, and the next Sign-in page says why. The shell
   sees no session and goes to /sign-in?next=<this page, with its query>. */
import { readSession, writeSession } from './mock/sessionStore';

let ended = false;
const hooks = new Set<() => void>();

/** Called by the API wrapper on `unauthenticated`. A no-op when nobody was signed in (nothing "ended"). */
export function endSession() {
  if (!readSession()) return;
  ended = true;
  writeSession(null);
  hooks.forEach((h) => h());
}

/** Sign-in page: did the last session end (rather than the user signing out)? Shows "Your session ended". */
export const sessionEnded = (): boolean => ended;
/** The notice was shown (or a new session started): don't show it again. */
export function ackSessionEnded() { ended = false; }

export function onSessionEnd(h: () => void): () => void {
  hooks.add(h);
  return () => hooks.delete(h);
}
