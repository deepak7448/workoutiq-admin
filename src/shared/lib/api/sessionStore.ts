/* The stored session (sessionStorage, validated on read). Storage only, no data: the app shell reads it synchronously
   (AdminApi.auth.session / subscribe) without loading the API client. sessionStorage, not localStorage: the staff
   member's name, email and role go when the tab closes, so the next person at a shared computer doesn't see them. */
import { readJson, removeKey, writeJson, STORAGE_KEYS } from '@/shared/storage';
import type { Session } from '@/shared/types/admin';

function isSession(v: unknown): v is Session {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return typeof o.userId === 'string' && typeof o.name === 'string' && typeof o.email === 'string'
    && (o.role === 'admin' || o.role === 'content_editor' || o.role === 'support');
}
/* Cached so useSyncExternalStore gets a stable snapshot; storage is read once per page load. */
let sessionCache: Session | null | undefined;
export function readSession(): Session | null {
  if (sessionCache === undefined) {
    // storage is untrusted: keep it only if it has the right shape (the server re-checks the account on every call)
    const raw = readJson<unknown>(STORAGE_KEYS.session, 'session');
    removeKey(STORAGE_KEYS.session); // the copy older builds kept in localStorage
    sessionCache = isSession(raw) ? raw : null;
  }
  return sessionCache;
}
export function writeSession(s: Session | null) {
  sessionCache = s;
  if (s) writeJson(STORAGE_KEYS.session, s, 'session');
  else removeKey(STORAGE_KEYS.session, 'session');
  sessionListeners.forEach((l) => l());
}
/** Tests: forget the cached session. */
export function __resetSessionForTests() { sessionCache = undefined; }
const sessionListeners = new Set<() => void>();
export function subscribeSession(l: () => void): () => void {
  sessionListeners.add(l);
  return () => sessionListeners.delete(l);
}

