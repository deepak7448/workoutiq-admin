/* TEST-ONLY. The fake backend's store: one in-memory document built from the seed, fresh for every test. */
import { notifyChange } from '@/shared/lib/api/changes';
import { unsimulated } from './connection';
import { freshDb } from './seed';
import type { DbShape } from './types';

let db: DbShape | null = null;

export function getDb(): DbShape {
  db ??= freshDb();
  return db;
}

/** After a change: tell the query cache (it re-reads what is on screen, without the simulated delay). */
export function commit(): void {
  unsimulated(notifyChange);
}

/** Back to the seed (between tests). */
export function resetDb(): void {
  db = null;
}
