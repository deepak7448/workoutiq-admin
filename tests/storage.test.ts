import { describe, expect, it, beforeEach } from 'vitest';
import { migrateLegacyKeys, readJson, STORAGE_KEYS } from '@/shared/storage';

/* The FITZONE -> workoutIQ rename moved the storage namespace from `fz-admin.` to `wiq-admin.`. Saved settings and
   the session must move with it, not vanish silently. */
describe('storage namespace migration (fz-admin. -> wiq-admin.)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('moves legacy keys to the new namespace and removes the old ones', () => {
    localStorage.setItem('fz-admin.nav-collapsed.v1', 'true');
    localStorage.setItem('unrelated', 'x');
    migrateLegacyKeys(localStorage);
    expect(localStorage.getItem('wiq-admin.nav-collapsed.v1')).toBe('true');
    expect(localStorage.getItem('fz-admin.nav-collapsed.v1')).toBeNull();
    expect(localStorage.getItem('unrelated')).toBe('x');
    expect(readJson<boolean>(STORAGE_KEYS.navCollapsed)).toBe(true);
  });

  it('never overwrites a value already saved under the new name', () => {
    sessionStorage.setItem('fz-admin.session.v1', '"offline"');
    sessionStorage.setItem('wiq-admin.session.v1', '"session"');
    migrateLegacyKeys(sessionStorage);
    expect(sessionStorage.getItem('wiq-admin.session.v1')).toBe('"session"');
    expect(sessionStorage.getItem('fz-admin.session.v1')).toBeNull();
  });

  it('is a no-op when there is nothing to migrate', () => {
    localStorage.setItem('wiq-admin.nav-collapsed.v1', '{}');
    migrateLegacyKeys(localStorage);
    expect(localStorage.length).toBe(1);
    expect(localStorage.getItem('wiq-admin.nav-collapsed.v1')).toBe('{}');
  });
});
