/* The demo store: one in-memory document, mirrored to localStorage so changes survive a reload (labelled demo data;
   "Reset data" in Review tools puts the seed back). A seed fingerprint change (new synced data) resets it too. */
import { readJson, removeKey, writeJson, STORAGE_KEYS } from '@/shared/storage';
import type { DbShape } from '@/shared/types/admin';
import { notifyChange } from '../changes';
import { freshDb, seedVersion } from './seed';

let db: DbShape | null = null;

export function getDb(): DbShape {
  if (db) return db;
  // localStorage is untrusted: use it only if it was written from the same seed and has the expected collections
  const saved = readJson<DbShape>(STORAGE_KEYS.db);
  db = looksValid(saved) ? saved : freshDb();
  return db;
}

const COLLECTIONS = ['exercises', 'exm', 'muscles', 'groups', 'programs', 'foods', 'users', 'reports', 'audit', 'featured'] as const;
function looksValid(d: DbShape | null): d is DbShape {
  if (!d || typeof d !== 'object' || d.seed !== seedVersion()) return false;
  return COLLECTIONS.every((k) => Array.isArray(d[k])) && typeof d.media === 'object' && typeof d.models === 'object' && typeof d.seq === 'number';
}

/** Persist after a mutation and tell the query cache (it re-reads what is on screen). */
export function commit(): void {
  if (!db) return;
  writeJson(STORAGE_KEYS.db, db);
  notifyChange();
}

export function resetDb(): void {
  db = freshDb();
  removeKey(STORAGE_KEYS.db);
  notifyChange();
}


/** Tests: a fresh in-memory store, nothing read from storage. */
export function __setDbForTests(next: DbShape | null) {
  db = next;
}
