/* All admin UI text comes from copy_admin.json through t(). Keys are type-checked: CopyKey is every path to a
   string in the file, so a typo fails `npm run typecheck`, and tests/copy.test.ts checks every t('…') literal.

   t('users.suspend_title', { name: 'Diya R.' })  -> "Suspend Diya R.?"
   tn('common.rows_count', 1)                      -> "1 row"   (uses the `_one` key when n === 1 and it exists)
   Placeholders are {name}. A placeholder without a value stays visible ({name}), so a missing param shows up in
   review instead of printing "undefined". */
import { COPY_ADMIN, COPY_STATES, type CopyAdmin } from '@/shared/data/copy';

type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? `${P}${K}`
    : T[K] extends Record<string, unknown>
      ? Leaves<T[K], `${P}${K}.`>
      : never;
}[keyof T & string];

/** Every key in copy_admin.json that holds a string. A string the admin needs that isn't there yet goes to the
    content-curator for ../fitzone-design/data/copy_admin.json (then `npm run sync`); there is no local overlay. */
export type CopyKey = Leaves<CopyAdmin>;
export type CopyParams = Record<string, string | number>;

/* Some keys contain dots themselves (dashboard.audit_actions["user.suspend"]), so each level tries the shortest
   segment first, then longer joined ones. */
function walk(o: unknown, parts: string[]): unknown {
  if (!parts.length) return o;
  if (o == null || typeof o !== 'object') return undefined;
  const rec = o as Record<string, unknown>;
  for (let i = 1; i <= parts.length; i++) {
    const k = parts.slice(0, i).join('.');
    if (k in rec) {
      const v = walk(rec[k], parts.slice(i));
      if (v !== undefined) return v;
    }
  }
  return undefined;
}
function lookup(path: string): unknown {
  return walk(COPY_ADMIN, path.split('.'));
}

/** True when copy_admin.json has a string at this path (for dynamic keys such as `${area}.loading`). */
export function hasCopy(path: string): path is CopyKey {
  return typeof lookup(path) === 'string';
}

export function fill(template: string, params: CopyParams = {}): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
}

export class MissingCopyError extends Error {}

/** The string at `key`, with {placeholders} filled. Throws for a missing key outside production (like the prototype),
    so a missing string fails tests instead of shipping. In production it shows the key. */
export function t(key: CopyKey, params?: CopyParams): string {
  const v = lookup(key);
  if (typeof v !== 'string') {
    if (process.env.NODE_ENV === 'production') return key;
    throw new MissingCopyError(`copy_admin.json has no string at ${key}`);
  }
  return fill(v, params);
}

/** Dynamic key (built at runtime, e.g. `nav.${area}`): checked at runtime only. Prefer t() with a literal. */
export function tk(key: string, params?: CopyParams): string {
  return t(key as CopyKey, params);
}

/** Count form: `key_one` when n is 1 and that key exists, else `key`. {n} is always filled. */
export function tn(key: CopyKey, n: number, params: CopyParams = {}): string {
  const one = `${key}_one`;
  return n === 1 && hasCopy(one) ? t(one, { ...params, n }) : t(key, { ...params, n });
}

/** copy_states.json strings (shared with the phone: 3D covers, reload). */
export function ts(key: string, params?: CopyParams): string {
  const v = COPY_STATES[key];
  if (typeof v !== 'string') {
    if (process.env.NODE_ENV === 'production') return key;
    throw new MissingCopyError(`copy_states.json has no string at ${key}`);
  }
  return fill(v, params);
}
