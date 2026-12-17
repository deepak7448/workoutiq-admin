import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('npm run sync -- --check', () => {
  it('data, tokens, the anatomy3d port and the brand files match fitzone-design', () => {
    const out = execFileSync(process.execPath, [join(__dirname, '..', 'tools/sync.mjs'), '--check'], { encoding: 'utf8' });
    expect(out).toMatch(/OK.*5 brand icons, brand colours/);
  });
});
