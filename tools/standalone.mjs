/* output: 'standalone' bundles a minimal server at .next/standalone/server.js, without the static assets
   (.next/static) or public/. `npm run build` runs this after `next build` (postbuild) to copy them in, so
   `npm start` (node .next/standalone/server.js) serves the full app. `next start` does not work with standalone. */
import { cpSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const ICON_ROUTES = ['/favicon.ico', '/icon.svg', '/apple-icon.png', '/manifest.webmanifest'];

if (process.env.VERCEL) {
  process.stdout.write('standalone: skipped on Vercel\n');
  process.exit(0);
}

const OUT = join(ROOT, '.next/standalone');
if (!existsSync(join(OUT, 'server.js'))) {
  process.stderr.write('standalone: .next/standalone/server.js is missing. Run `npm run build` first.\n');
  process.exit(1);
}
const copy = (from, to) => {
  if (!existsSync(from)) return;
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
  process.stdout.write(`standalone: copied ${from.replace(ROOT + '/', '')} -> ${to.replace(ROOT + '/', '')}\n`);
};
copy(join(ROOT, '.next/static'), join(OUT, '.next/static'));
copy(join(ROOT, 'public'), join(OUT, 'public'));

/* Brand icons (synced from ../fitzone-design/brand by tools/sync.mjs): fail the build if a metadata route, its <head>
   tag or a manifest icon went missing, so a rename upstream can't silently ship an app without icons. */
const routes = Object.values(JSON.parse(readFileSync(join(ROOT, '.next/app-path-routes-manifest.json'), 'utf8')));
const head = readFileSync(join(ROOT, '.next/server/app/sign-in.html'), 'utf8');
const missing = [
  ...ICON_ROUTES.filter((r) => !routes.includes(r)).map((r) => `route ${r}`),
  ...['rel="icon" href="/favicon.ico', 'rel="icon" href="/icon.svg', 'rel="apple-touch-icon" href="/apple-icon.png', 'rel="manifest" href="/manifest.webmanifest"']
    .filter((tag) => !head.includes(tag)).map((tag) => `<head> tag ${tag}`),
  ...['icon-192.png', 'icon-512.png'].filter((f) => !existsSync(join(OUT, 'public', f))).map((f) => `public/${f}`),
];
if (missing.length) {
  process.stderr.write(`standalone: brand icons missing from the build:\n  ${missing.join('\n  ')}\n`);
  process.exit(1);
}
process.stdout.write(`standalone: brand icon routes OK (${ICON_ROUTES.join(', ')}; manifest icons 192 + 512)\n`);
