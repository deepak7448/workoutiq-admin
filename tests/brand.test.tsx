import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import manifest from '@/app/manifest';
import { SignInForm } from '@/features/auth/components/SignInForm';
import { t } from '@/shared/copy';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Brand } from '@/shared/layout/Brand';
import { Providers } from '@/shared/layout/Providers';
import { BRAND_BG } from '@/shared/ui/brand.generated';
import { LogoMark } from '@/shared/ui/LogoMark';
import { devSignInAs } from './fake-api/server';
import { nav } from './helpers/next';

const ROOT = join(__dirname, '..');
const BRAND = join(ROOT, '..', 'fitzone-design', 'brand');
const read = (p: string) => readFileSync(p, 'utf8');

describe('LogoMark', () => {
  it('is the brand mark drawn in currentColor, aria-hidden by default', () => {
    const { container } = render(<LogoMark />);
    const svg = container.querySelector('svg.lmk')!;
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('focusable', 'false');
    expect(svg).toHaveAttribute('viewBox', '0 0 100 100');
    expect(svg.querySelector('polyline')).toHaveAttribute('stroke', 'currentColor');
    const dot = svg.querySelector('circle')!;
    expect(dot).toHaveAttribute('fill', 'currentColor');
    expect(dot).toHaveClass('lmk-dot');
    expect(svg.querySelectorAll('rect')).toHaveLength(0);
    expect(svg).not.toHaveClass('lmk-spark');
    // same geometry and draw order as the canonical brand file (only the paint differs)
    const canon = read(join(BRAND, 'workoutiq-mark.svg'));
    expect(canon).toContain(`points="${svg.querySelector('polyline')!.getAttribute('points')}"`);
    expect(canon).toContain('stroke-width="13.5"');
    const geo = ['cx', 'cy', 'r'] as const;
    const c = /<circle\b([^>]*)\/?>/.exec(canon)![1];
    expect(geo.map((a) => dot.getAttribute(a))).toEqual(geo.map((a) => new RegExp(`\\b${a}="([^"]*)"`).exec(c)?.[1] ?? null));
    // the polyline is drawn first (under the dot), as in the brand file
    expect(svg.firstElementChild?.tagName).toBe('polyline');
    expect(canon.indexOf('<polyline')).toBeLessThan(canon.indexOf('<circle'));
  });
  it('standalone: a label makes it an image; spark paints the dot with --accent', () => {
    render(<LogoMark label="workoutIQ" spark />);
    const img = screen.getByRole('img', { name: 'workoutIQ' });
    expect(img).not.toHaveAttribute('aria-hidden');
    expect(img).toHaveClass('lmk-spark');
    expect(read(join(ROOT, 'src/shared/layout/layout.css'))).toMatch(/\.lmk-spark \.lmk-dot \{ fill: var\(--accent\); \}/);
  });
});

describe('Brand', () => {
  it('mark in its tile + wordmark ("IQ" in the accent) + Admin console, one accessible text', () => {
    const { container } = render(<Brand />);
    const brand = container.querySelector('.brand')!;
    expect(brand.firstElementChild).toHaveClass('brand-tile');
    expect(brand.querySelector('.brand-tile svg.lmk[aria-hidden="true"]')).not.toBeNull();
    expect(brand.querySelector('.brand-name .iq')).toHaveTextContent('IQ');
    expect(brand).toHaveTextContent(`${t('shell.brand_name')}${t('shell.console_name')}`);
  });
  it('shows in the signed-in nav', () => {
    devSignInAs('admin');
    nav.path = '/dashboard';
    render(<Providers><AdminShell><h1 data-page-title tabIndex={-1}>x</h1></AdminShell></Providers>);
    const navEl = screen.getAllByRole('navigation', { name: t('nav.label') })[0];
    expect(navEl.querySelector('.brand svg.lmk[aria-hidden="true"]')).not.toBeNull();
    expect(navEl).toHaveTextContent(t('shell.brand_name'));
  });
  it('collapsed rail (<1280px): the mark stays visible, the wordmark is visually hidden (not display:none)', () => {
    const css = read(join(ROOT, 'src/shared/layout/layout.css'));
    const collapsed = css.slice(css.indexOf('@media (max-width: 1279px)'));
    const rule = /\.app > \.anav \.brand-text \{([^}]*)\}/.exec(collapsed);
    expect(rule?.[1]).toMatch(/clip: rect\(0, 0, 0, 0\)/);
    expect(rule?.[1]).not.toMatch(/display: none/);
    expect(collapsed).not.toMatch(/\.brand \.lmk[^{]*\{[^}]*display: none/);
    expect(css).toMatch(/\.brand \.lmk \{[^}]*width: 28px; height: 28px; color: var\(--text\);/);
  });
  it('the sign-in card has the brand (mark + wordmark) and the console tag in its brand panel', () => {
    const { container } = render(<Providers><SignInForm /></Providers>);
    expect(container.querySelector('.card.signin .signin-intro .brand .brand-tile svg.lmk[aria-hidden="true"]')).not.toBeNull();
    expect(container.querySelector('.card.signin .brand')).toHaveTextContent(/^workoutIQ$/);
    expect(container.querySelector('.card.signin .signin-intro')).toHaveTextContent(t('shell.console_name'));
  });
});

describe('brand icons and manifest', () => {
  it('brand files are byte-identical to fitzone-design/brand (sync.test.ts runs sync --check)', () => {
    for (const [src, dst] of [
      ['workoutiq-favicon.svg', 'src/app/icon.svg'], ['favicon.ico', 'src/app/favicon.ico'],
      ['png/apple-touch-icon-180.png', 'src/app/apple-icon.png'],
      ['png/icon-192.png', 'public/icon-192.png'], ['png/icon-512.png', 'public/icon-512.png'],
    ]) expect(readFileSync(join(ROOT, dst)).equals(readFileSync(join(BRAND, src))), dst).toBe(true);
  });
  it('manifest: names, --bg from tokens, 192 + 512 icons that exist in public/', () => {
    const m = manifest();
    expect(m.name).toBe('workoutIQ Admin');
    expect(m.short_name).toBe('workoutIQ');
    const bg = /:root\s*\{[^}]*--bg:\s*(#[0-9a-fA-F]{6});/.exec(read(join(ROOT, 'src/app/tokens.css')))![1];
    expect(BRAND_BG).toBe(bg);
    expect(m.theme_color).toBe(bg);
    expect(m.background_color).toBe(bg);
    expect(m.icons?.map((i) => [i.src, i.sizes, i.purpose])).toEqual([
      ['/icon-192.png', '192x192', undefined], ['/icon-512.png', '512x512', 'any'], ['/icon-512.png', '512x512', 'maskable'],
    ]);
    for (const i of m.icons ?? []) expect(existsSync(join(ROOT, 'public', i.src))).toBe(true);
  });
  // The build itself fails (tools/standalone.mjs, postbuild) when a route or <head> tag is missing; this re-checks the
  // last build's route table when there is one that is newer than the icon sources (`npm test` runs before
  // `npm run build`, so a build from before an icon change is stale, not wrong).
  const ROUTES = join(ROOT, '.next/app-path-routes-manifest.json');
  const built = existsSync(ROUTES) && ['src/app/manifest.ts', 'src/app/favicon.ico', 'src/app/apple-icon.png', 'src/app/icon.svg']
    .every((f) => statSync(join(ROOT, f)).mtimeMs <= statSync(ROUTES).mtimeMs);
  it.skipIf(!built)('icon routes are in the build output', () => {
    const routes = Object.values(JSON.parse(read(ROUTES)));
    expect(routes).toEqual(expect.arrayContaining(['/favicon.ico', '/icon.svg', '/apple-icon.png', '/manifest.webmanifest']));
  });
});
