/* The UI's RBAC is roles.matrix from admin_demo.json (synced as src/data/roles_matrix.json; the backend reads the same
   file): the same rules fitzone-design/tools/check_admin.py asserts for PLAN.md v0.9. If the matrix changes, both
   fail together. */
import { describe, expect, it } from 'vitest';
import { AREAS, areaForPath, can, MATRIX, visibleAreas } from '@/shared/lib/rbac';
import { safeNext } from '@/shared/lib/nav';
import type { Area } from '@/shared/types/data';
import { ADMIN_DEMO } from './fake-api/data';

const applicable = Object.fromEntries(ADMIN_DEMO.roles.areas.map((a) => [a.id, a.applicable_actions])) as Record<Area, string[]>;
const CONTENT: Area[] = ['exercises', 'muscles', 'mapping', 'media', 'programs', 'nutrition', 'featured'];

describe('RBAC matrix (mirrors check_admin.py)', () => {
  it('is exactly the canonical roles.matrix the backend enforces', () => {
    expect(MATRIX).toEqual(ADMIN_DEMO.roles.matrix);
  });
  it('13 nav areas plus audit, each with a matrix row per role', () => {
    expect(AREAS).toHaveLength(13);
    // audit is not a nav item (roles.rules): it gates the dashboard's change log
    const dataAreas = new Set<string>([...AREAS, 'audit']);
    expect(new Set(Object.keys(applicable))).toEqual(dataAreas);
    for (const r of ['admin', 'content_editor', 'support'] as const) expect(new Set(Object.keys(MATRIX[r]))).toEqual(dataAreas);
  });
  it('no action without view; only applicable actions', () => {
    for (const r of ['admin', 'content_editor', 'support'] as const) {
      for (const a of AREAS) {
        const acts = MATRIX[r][a];
        expect(acts.every((x) => applicable[a].includes(x))).toBe(true);
        if (acts.length) expect(acts).toContain('view');
      }
    }
  });
  it('admin can do everything', () => {
    for (const a of AREAS) for (const x of applicable[a]) expect(can('admin', a, x as never)).toBe(true);
  });
  it('content editor: full content, anatomy view only, no users/reports/subscriptions/config', () => {
    for (const a of CONTENT) for (const x of applicable[a]) expect(can('content_editor', a, x as never)).toBe(true);
    expect(MATRIX.content_editor.anatomy).toEqual(['view']);
    for (const a of ['users', 'reports', 'subscriptions', 'config'] as Area[]) expect(can('content_editor', a, 'view')).toBe(false);
  });
  it('support: users without delete, reports edit, subscriptions view, content read-only, no config', () => {
    expect(can('support', 'users', 'view')).toBe(true);
    expect(can('support', 'users', 'delete')).toBe(false);
    expect(can('support', 'reports', 'edit')).toBe(true);
    expect(MATRIX.support.subscriptions).toEqual(['view']);
    for (const a of [...CONTENT, 'anatomy' as Area]) expect(MATRIX.support[a]).toEqual(['view']);
    expect(visibleAreas('support')).not.toContain('config');
  });
  it('signed out can do nothing', () => {
    expect(visibleAreas(null)).toEqual([]);
  });
});

describe('route helpers', () => {
  it('maps sub-routes to their area', () => {
    expect(areaForPath('/exercises/new')).toBe('exercises');
    expect(areaForPath('/anatomy/mesh-mapping')).toBe('anatomy');
    expect(areaForPath('/sign-in')).toBeNull();
  });
  it('safeNext only allows same-origin admin paths', () => {
    expect(safeNext('/users/u_002')).toBe('/users/u_002');
    expect(safeNext('//evil.example/x')).toBe('/dashboard');
    expect(safeNext('https://evil.example/')).toBe('/dashboard');
    expect(safeNext('/\\evil.example')).toBe('/dashboard');
    expect(safeNext('/sign-in')).toBe('/dashboard');
    expect(safeNext(null)).toBe('/dashboard');
  });
});
