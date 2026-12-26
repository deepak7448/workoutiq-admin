/* Browser storage behind one small API, safe during server rendering (no window) and when storage is blocked
   (private mode, quota): reads fall back to null, writes are dropped. Every key is namespaced `wiq-admin.`.
   The product was renamed FITZONE -> workoutIQ (2026-12-07); keys written under the old `fz-admin.` namespace are
   moved once per storage area on first access (migrateLegacyKeys), so the saved session and settings survive. */
const NS = 'wiq-admin.';
const LEGACY_NS = 'fz-admin.';
const migrated = new Set<Storage>();

function store(kind: 'local' | 'session'): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    const s = kind === 'local' ? window.localStorage : window.sessionStorage;
    if (!migrated.has(s)) {
      migrated.add(s);
      migrateLegacyKeys(s);
    }
    return s;
  } catch {
    return null;
  }
}

/** Move every `fz-admin.*` key to `wiq-admin.*` (a value already under the new name wins), then drop the old key.
 *  Values are copied as-is: readers validate them as before (they are untrusted either way). */
export function migrateLegacyKeys(s: Storage): void {
  try {
    const legacy: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k && k.startsWith(LEGACY_NS)) legacy.push(k);
    }
    for (const k of legacy) {
      const next = NS + k.slice(LEGACY_NS.length);
      const v = s.getItem(k);
      if (v != null && s.getItem(next) == null) s.setItem(next, v);
      s.removeItem(k);
    }
  } catch {
    /* quota or blocked: keep the old keys; the app reads nothing from them */
  }
}

export function readJson<T>(key: string, kind: 'local' | 'session' = 'local'): T | null {
  const s = store(kind);
  if (!s) return null;
  try {
    const raw = s.getItem(NS + key);
    return raw == null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
}

export function writeJson(key: string, value: unknown, kind: 'local' | 'session' = 'local'): void {
  const s = store(kind);
  if (!s) return;
  try {
    s.setItem(NS + key, JSON.stringify(value));
  } catch {
    /* quota or blocked: the in-memory copy still works for this session */
  }
}

export function removeKey(key: string, kind: 'local' | 'session' = 'local'): void {
  const s = store(kind);
  if (!s) return;
  try {
    s.removeItem(NS + key);
  } catch {
    /* ignore */
  }
}

export const STORAGE_KEYS = {
  session: 'session.v1',
  navCollapsed: 'nav-collapsed.v1',
  exercisesView: 'exercises-view.v1',
  nutritionView: 'nutrition-view.v1',
  dashboardDays: 'dashboard-days.v1',
} as const;
