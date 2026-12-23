import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hasCopy, t, tn, MissingCopyError } from '@/shared/copy';
import { COPY_ADMIN, COPY_STATES } from '@/shared/data/copy';

const SRC = join(__dirname, '..', 'src');
const files = (function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(f)) out.push(p);
  }
  return out;
})(SRC);

function leaves(o: unknown, pre = ''): string[] {
  if (!o || typeof o !== 'object') return [pre];
  return Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => leaves(v, pre ? `${pre}.${k}` : k));
}

describe('copy', () => {
  it('every t()/tn() literal key exists in copy_admin.json', () => {
    const missing: string[] = [];
    let n = 0;
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      for (const m of text.matchAll(/\bt[n]?\(\s*'([a-z0-9_.]+)'/g)) {
        n++;
        if (!hasCopy(m[1])) missing.push(`${relative(SRC, f)}: ${m[1]}`);
      }
      // ternaries inside t(): t(cond ? 'a.b' : 'c.d')
      for (const m of text.matchAll(/\bt\([^()']*\?\s*'([a-z0-9_.]+)'\s*:\s*'([a-z0-9_.]+)'/g)) {
        for (const k of [m[1], m[2]]) if (!hasCopy(k)) missing.push(`${relative(SRC, f)}: ${k}`);
      }
    }
    expect(n).toBeGreaterThan(100);
    expect(missing).toEqual([]);
  });

  it('every ts() literal exists in copy_states.json strings', () => {
    const missing: string[] = [];
    for (const f of files) {
      for (const m of readFileSync(f, 'utf8').matchAll(/\bts\(\s*'([a-z0-9_]+)'/g)) if (!(m[1] in COPY_STATES)) missing.push(m[1]);
    }
    expect(missing).toEqual([]);
  });

  it('copy_admin.json is the only admin copy source (no local overlay or fork of it under src/)', () => {
    // Any JSON outside src/data (a synced copy of ../fitzone-design/data) would be a fork; new strings go to the
    // content-curator for fitzone-design/data/copy_admin.json instead.
    const stray: string[] = [];
    (function walk(dir: string) {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) { if (p !== join(SRC, 'data')) walk(p); }
        else if (f.endsWith('.json')) stray.push(relative(SRC, p));
      }
    })(SRC);
    expect(stray).toEqual([]);
    // src/data holds copy, the 3D body's manifest and the RBAC matrix only: every record comes from the backend
    expect(readdirSync(join(SRC, 'data')).sort()).toEqual(['anatomy_manifest.json', 'copy_admin.json', 'copy_explore.json', 'copy_states.json', 'roles_matrix.json']);
    const jsonImports = files.flatMap((f) =>
      [...readFileSync(f, 'utf8').matchAll(/from\s+'([^']+\.json)'/g)].map((m) => m[1]).filter((m) => !m.startsWith('@/data/')),
    );
    expect(jsonImports).toEqual([]);
    // Phone-only copy is never synced in (tools/sync.mjs DATA_SKIP).
    expect(readdirSync(join(SRC, 'data'))).not.toContain('copy_app.json');
    expect(leaves(COPY_ADMIN).length).toBeGreaterThan(100);
  });

  it('t() fills params, picks _one forms, and throws on a missing key outside production', () => {
    expect(t('access.denied', { area: 'Users' })).toBe("You don't have access to Users. Ask an admin.");
    expect(tn('common.rows_count', 1)).toBe(t('common.rows_count_one', { n: 1 }));
    expect(() => t('nope.missing' as never)).toThrow(MissingCopyError);
  });

  it('keys with dots inside (audit actions) resolve', () => {
    expect(hasCopy('dashboard.audit_actions.user.suspend')).toBe(true);
  });
});
