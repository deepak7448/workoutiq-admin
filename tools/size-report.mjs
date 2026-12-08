// First-load JS per route after `npm run build` (Turbopack's build output doesn't print sizes).
// Reads each prerendered page's HTML, collects the /_next/static chunks it loads, and sums raw + gzip bytes.
// Dynamic routes ([id]) aren't prerendered; they load the same shell chunks plus their page chunk.
// Usage: node tools/size-report.mjs [--json]
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const ROOT = join(import.meta.dirname, '..');
const APP = join(ROOT, '.next/server/app');
if (!existsSync(APP)) { console.error('Run `npm run build` first.'); process.exit(1); }

const walk = (d, out = []) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p, out); else if (f.endsWith('.html')) out.push(p); } return out; };
const sizeCache = new Map();
const size = (chunk) => {
  if (!sizeCache.has(chunk)) {
    const buf = readFileSync(join(ROOT, '.next', chunk.replace(/^\/_next\//, '')));
    sizeCache.set(chunk, { raw: buf.length, gz: gzipSync(buf, { level: 9 }).length });
  }
  return sizeCache.get(chunk);
};
const kb = (n) => (n / 1024).toFixed(1);

const rows = walk(APP).map((f) => {
  const html = readFileSync(f, 'utf8');
  const chunks = [...new Set([...html.matchAll(/\/_next\/static\/chunks\/[\w.-]+\.js/g)].map((m) => m[0]))];
  const tot = chunks.reduce((a, c) => { const s = size(c); return { raw: a.raw + s.raw, gz: a.gz + s.gz }; }, { raw: 0, gz: 0 });
  return { route: '/' + relative(APP, f).replace(/\.html$/, '').replace(/^index$/, ''), chunks, ...tot };
}).sort((a, b) => a.route.localeCompare(b.route));

const shared = rows.length ? rows.map((r) => new Set(r.chunks)).reduce((a, b) => new Set([...a].filter((x) => b.has(x)))) : new Set();
const sharedSize = [...shared].reduce((a, c) => { const s = size(c); return { raw: a.raw + s.raw, gz: a.gz + s.gz }; }, { raw: 0, gz: 0 });

if (process.argv.includes('--json')) { console.log(JSON.stringify({ rows, shared: sharedSize }, null, 2)); process.exit(0); }
console.log('Route'.padEnd(28) + 'First-load JS (raw)'.padStart(20) + 'gzip'.padStart(10) + '  route-only gzip');
for (const r of rows) {
  const own = r.chunks.filter((c) => !shared.has(c)).reduce((a, c) => a + size(c).gz, 0);
  console.log(r.route.padEnd(28) + `${kb(r.raw)} kB`.padStart(20) + `${kb(r.gz)} kB`.padStart(10) + `  ${kb(own)} kB`);
}
console.log(`Shared by all: ${shared.size} chunks, ${kb(sharedSize.raw)} kB raw, ${kb(sharedSize.gz)} kB gzip`);
