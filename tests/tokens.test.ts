import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');
const CANON = join(ROOT, '..', '.claude/skills/fitzone-design-system/tokens-v1.css');

function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

describe('design tokens', () => {
  it('src/app/tokens.css is byte-identical to the canonical tokens-v1.css', () => {
    expect(readFileSync(join(ROOT, 'src/app/tokens.css')).equals(readFileSync(CANON))).toBe(true);
  });

  it('no hex colour outside tokens.css (code and styles)', () => {
    const HEX = /#[0-9a-fA-F]{3,8}(?![\w-])/g;
    const offenders: string[] = [];
    for (const f of walk(join(ROOT, 'src'))) {
      if (!/\.(tsx?|css|mjs|js)$/.test(f) || f.endsWith('tokens.css') || f.endsWith('anatomy3d.js') || f.endsWith('icons.generated.ts')
        // brand.generated.ts: BRAND_BG for the web manifest, generated from tokens-v1.css by tools/sync.mjs (sync --check)
        || f.endsWith('brand.generated.ts')) continue;
      const text = readFileSync(f, 'utf8');
      for (const m of text.matchAll(HEX)) {
        if (![4, 5, 7, 9].includes(m[0].length)) continue; // colours are #rgb, #rgba, #rrggbb, #rrggbbaa
        offenders.push(`${relative(ROOT, f)}: ${m[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
