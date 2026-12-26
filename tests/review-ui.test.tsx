/* Shared UI and shell fixes from the design / a11y review: chart toggle icon size, one card title, sign-in demo
   accounts, pagination focus, table options, radiogroup keys, breadcrumbs back arrow, title + tags on one line,
   per-record document titles, the Back online toast, upload focus, read-only lists, No access frame, copy. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AccessDenied } from '@/features/auth/components/AccessDenied';
import { SignInForm } from '@/features/auth/components/SignInForm';
import { t } from '@/shared/copy';
import { AdminShell } from '@/shared/layout/AdminShell';
import { PageHeader } from '@/shared/layout/PageHeader';
import { Providers } from '@/shared/layout/Providers';
import { TopBar } from '@/shared/layout/TopBar';
import { requestTitleFocus } from '@/shared/lib/focus';
import { AreaChart, axisTicks } from '@/shared/ui/AreaChart';
import { Card } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { ReadOnlyList } from '@/shared/ui/ListField';
import { UploadField, type UploadPhase } from '@/shared/ui/UploadField';
import { devSignInAs, readSession } from './fake-api/server';
import { setMode } from './fake-api/connection';
import { DEMO_AUTH } from './fake-api/data';
import { toasts } from './helpers/people';
import { nav } from './helpers/next';

const ROOT = join(__dirname, '..');
const wrap = (ui: React.ReactNode) => render(<Providers><div data-app-root>{ui}</div></Providers>);

describe('dashboard area chart', () => {
  const points = [{ date: '2026-12-01', value: 3 }, { date: '2026-12-02', value: 1250 }];
  it('only the plot svg scales; the head icon keeps its .ico size; no bubble until a day is hovered', () => {
    wrap(<AreaChart id="c" title="Daily active users" emptyText="No active users" icon="group" tone="accent" points={points} />);
    const plot = screen.getByRole('img', { name: /Daily active users/ });
    expect(plot).toHaveClass('chart-svg');
    expect(plot).toHaveAccessibleName('Daily active users. 1 Dec 2026: 3, 2 Dec 2026: 1,250');
    const ico = document.querySelector('.card-head .ico-tile svg');
    expect(ico).toHaveClass('ico');
    expect(ico).not.toHaveClass('chart-svg');
    // the stylesheet must not size every svg in a chart card (that matched the icon)
    const css = readFileSync(join(ROOT, 'src/shared/ui/styles/charts.css'), 'utf8');
    expect(css).not.toMatch(/\.chart\s+svg\b/);
    expect(css).toMatch(/\.chart \.chart-svg \{[^}]*width: 100%/);
    expect(screen.getByRole('heading', { level: 2, name: 'Daily active users' })).toHaveClass('card-title');
    expect(plot.querySelector('.bubble')).toBeNull();
    expect(plot.querySelectorAll('.dot')).toHaveLength(2);
  });
  it('the bubble follows the hovered point and goes away when the pointer leaves', async () => {
    const user = userEvent.setup();
    wrap(<AreaChart id="c" title="Workouts" emptyText="No workouts logged" icon="fitness_center" tone="violet" points={points} />);
    const plot = screen.getByRole('img', { name: /Workouts/ });
    expect(plot.closest('.card')).toHaveClass('chart', 'tone-violet');
    await user.hover(plot.querySelectorAll('.hit')[0]);
    expect(plot.querySelector('.bubble')).toHaveTextContent('31 Dec');
    await user.unhover(plot);
    expect(plot.querySelector('.bubble')).toBeNull();
  });
  it('axis ticks: five whole numbers that reach the max; all-zero data reads 0, 5, 10', () => {
    expect(axisTicks(842)).toEqual([0, 250, 500, 750, 1000]);
    expect(axisTicks(3920)).toEqual([0, 1000, 2000, 3000, 4000]);
    expect(axisTicks(7)).toEqual([0, 2, 4, 6, 8]);
    expect(axisTicks(9)).toEqual([0, 5, 10, 15, 20]);
    expect(axisTicks(0)).toEqual([0, 5, 10]);
  });
  it('an all-zero fortnight still draws a flat line on the baseline, with one line saying so (also read out)', () => {
    const zeros = Array.from({ length: 14 }, (_, i) => ({ date: `2026-12-${String(i + 10).padStart(2, '0')}`, value: 0 }));
    wrap(<AreaChart id="z" title="Workouts" emptyText="No workouts logged" icon="fitness_center" tone="violet" points={zeros} />);
    const plot = screen.getByRole('img', { name: /Workouts/ });
    const ys = new Set([...plot.querySelectorAll('.dot')].map((c) => c.getAttribute('cy')));
    expect(ys.size).toBe(1);
    expect(plot.querySelector('.bubble')).toBeNull();
    expect(plot.querySelector('.chart-empty')).toHaveTextContent('No workouts logged');
    expect(plot.getAttribute('aria-label')).toContain('No workouts logged');
  });
  it('a series with any real value has no empty line', () => {
    wrap(<AreaChart id="c" title="Workouts" emptyText="No workouts logged" icon="fitness_center" tone="violet" points={points} />);
    expect(document.querySelector('.chart-empty')).toBeNull();
  });
});

describe('cards', () => {
  it('Card titles use the one shared card-title (h2, or h3 when nested)', () => {
    wrap(<><Card title="Recent changes" titleId="rc"><p>x</p></Card><Card title="Day A" titleLevel={3}><p>y</p></Card></>);
    expect(screen.getByRole('heading', { level: 2, name: 'Recent changes' })).toHaveClass('card-title');
    expect(screen.getByRole('region', { name: 'Recent changes' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Day A' })).toHaveClass('card-title');
  });
  it('GCC card head: title + lead in the head, actions and the ↗ open link on the right; a divider under the head', () => {
    wrap(<Card title="Recent changes" titleId="rc" lead="Latest updates" openHref="/dashboard/audit" actions={<button type="button">Act</button>}><p>x</p></Card>);
    const head = document.querySelector('.card > .card-head') as HTMLElement;
    expect(head).toHaveTextContent('Latest updates');
    const open = within(head).getByRole('link', { name: t('common.open_card', { title: 'Recent changes' }) });
    expect(open).toHaveAttribute('href', '/dashboard/audit');
    expect(open).toHaveAttribute('title', t('common.open_card', { title: 'Recent changes' }));
    expect(open.closest('.card-acts')).toContainElement(within(head).getByRole('button', { name: 'Act' }));
    const css = readFileSync(join(ROOT, 'src/shared/ui/styles/surfaces.css'), 'utf8');
    expect(css).toMatch(/\.card > \.card-head[^{]*\{[^}]*border-bottom: 1px solid var\(--line\)/);
  });
  it('no feature renders a card heading with the old ad-hoc h2.h3 / h2.h2 classes', () => {
    const offenders: string[] = [];
    const walk = (d: string) => readdirSync(d).forEach((f) => {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith('.tsx') && /<h2 className="h[23]"/.test(readFileSync(p, 'utf8'))) offenders.push(p);
    });
    walk(join(ROOT, 'src/features'));
    expect(offenders.map((p) => p.replace(ROOT, ''))).toEqual([]);
  });
});

describe('sign-in', () => {
  it('a staff email and password sign in; no demo accounts or demo notes are shown', async () => {
    const user = userEvent.setup();
    render(<Providers><SignInForm /></Providers>);
    expect(screen.queryByText(t('sign_in.demo_note'))).toBeNull();
    expect(screen.queryByRole('region', { name: t('demo_accounts.title') })).toBeNull();
    await user.type(screen.getByLabelText(t('sign_in.email_label')), 'fatima.a@example.com');
    await user.type(screen.getByLabelText(t('sign_in.password_label')), DEMO_AUTH.demo_password);
    await user.click(screen.getByRole('button', { name: t('sign_in.submit') }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/dashboard'));
  });
  it('no Remember me box: every staff sign-in lasts the standard time', () => {
    render(<Providers><SignInForm /></Providers>);
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
  it('mockup layout: brand panel with a decorative picture; no "Forgot password?" link', () => {
    const { container } = render(<Providers><SignInForm /></Providers>);
    expect(screen.getByText(t('sign_in.hero_title'))).toBeInTheDocument();
    expect(container.querySelector('svg.signin-art')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('link', { name: /forgot/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /forgot/i })).toBeNull();
  });
  it('sent by the page gate for an expired session: says why, signs that session out, and does not bounce back', async () => {
    devSignInAs('admin');
    nav.search = new URLSearchParams('next=%2Fusers&ended=session_expired');
    try {
      render(<Providers><SignInForm /></Providers>);
      expect(screen.getByText(t('errors.session_expired', { hours: 12 }))).toBeInTheDocument();
      await waitFor(() => expect(readSession()).toBeNull());
      expect(nav.replace).not.toHaveBeenCalled();
    } finally {
      nav.search = new URLSearchParams();
    }
  });
  it('arriving after Sign out focuses the sign-in title (not <body>)', () => {
    requestTitleFocus();
    render(<Providers><SignInForm /></Providers>);
    expect(screen.getByRole('heading', { level: 1, name: t('sign_in.title') })).toHaveFocus();
  });
  it('arriving from sign-in, the shell focuses the new page title on its first mount', async () => {
    devSignInAs('admin');
    requestTitleFocus();
    nav.path = '/dashboard';
    render(<Providers><AdminShell><h1 data-page-title tabIndex={-1}>Dashboard</h1></AdminShell></Providers>);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toHaveFocus());
  });
});

describe('pagination keeps focus at the last page (WCAG 2.4.3)', () => {
  it('Next becomes aria-disabled (not disabled), stays focused and ignores clicks', async () => {
    const user = userEvent.setup();
    const rows = Array.from({ length: 30 }, (_, i) => ({ id: `r${i}` }));
    wrap(<DataTable rows={rows} rowKey={(r) => r.id} label="Rows" pageSize={25} columns={[{ id: 'id', header: 'Id', cell: (r) => r.id }]} />);
    const next = screen.getByRole('button', { name: t('pagination.next') });
    await user.click(next);
    expect(next).toHaveFocus();
    expect(next).toHaveAttribute('aria-disabled', 'true');
    expect(next).not.toBeDisabled();
    await user.click(next);
    expect(screen.getByRole('button', { name: t('pagination.page_n', { page: 2 }) })).toHaveAttribute('aria-current', 'page');
  });
});

describe('data table options', () => {
  it('hideCount drops the row count; nowrap columns get the nowrap class; a row click previews, but not from its controls', async () => {
    const user = userEvent.setup();
    const onRow = vi.fn();
    const onBtn = vi.fn();
    wrap(<DataTable rows={[{ id: 'a' }]} rowKey={(r) => r.id} label="T" hideCount onRowClick={onRow}
      columns={[{ id: 'd', header: 'Date', nowrap: true, cell: () => '6 Dec 2026' }, { id: 'x', header: 'Actions', cell: () => <button type="button" onClick={onBtn}>Preview</button> }]} />);
    expect(screen.queryByText(/row/)).toBeNull();
    const cell = screen.getByText('6 Dec 2026');
    expect(cell).toHaveClass('nowrap');
    await user.click(cell);
    expect(onRow).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(onBtn).toHaveBeenCalledTimes(1);
    expect(onRow).toHaveBeenCalledTimes(1);
    expect(cell.closest('tr')).not.toHaveAttribute('tabindex');
  });
});

describe('page header', () => {
  const me = { userId: 'u_1', role: 'admin' as const, name: 'Meera K.', email: 'meera.k@example.com' };
  const bar = <TopBar me={me} onMenu={() => undefined} menuOpen={false} />;
  it('tags sit on the title line; the trail is in the top bar with the parent crumb as the back arrow; detail pages name the record in the browser title', () => {
    const before = document.title;
    const { unmount } = wrap(<>{bar}<PageHeader title="Edit Flat bench press" crumbs={[{ label: 'Exercises', href: '/exercises' }, { label: 'Edit Flat bench press' }]} tags={<span className="tag">Published</span>} /></>);
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.parentElement).toHaveClass('ph-title');
    expect(h1.parentElement).toHaveTextContent('Published');
    const crumbs = screen.getByRole('navigation', { name: t('shell.breadcrumb_label') });
    expect(crumbs.closest('.atop')).not.toBeNull();
    const back = within(crumbs).getByRole('link', { name: 'Exercises' });
    expect(back).toHaveClass('crumb-back');
    expect(back.querySelector('svg')).not.toBeNull();
    expect(within(crumbs).getByText('Edit Flat bench press')).toHaveAttribute('aria-current', 'page');
    expect(document.title).toBe(`Edit Flat bench press · Exercises · ${t('common.app_name')}`);
    unmount();
    expect(document.title).toBe(before);
  });
  it('a top-level page: its name in the top bar (no breadcrumb nav), gone when the page goes', () => {
    const { rerender } = wrap(<>{bar}<PageHeader title="Dashboard" /></>);
    expect(document.querySelector('.atop-page')).toHaveTextContent('Dashboard');
    expect(screen.queryByRole('navigation', { name: t('shell.breadcrumb_label') })).toBeNull();
    rerender(<Providers><div data-app-root>{bar}</div></Providers>);
    expect(document.querySelector('.atop-page')).toHaveTextContent('');
  });
});

describe('connection (the browser\'s online / offline events)', () => {
  it('offline shows the banner and says nothing yet; back online hides it and says Back online', async () => {
    devSignInAs('admin');
    nav.path = '/dashboard';
    render(<Providers><AdminShell><h1 data-page-title tabIndex={-1}>x</h1></AdminShell></Providers>);
    act(() => setMode('offline'));
    expect(await screen.findByText(t('common.offline_banner'))).toBeInTheDocument();
    expect(toasts()).not.toContain(t('toast.online_again'));
    act(() => setMode('normal'));
    await waitFor(() => expect(toasts()).toContain(t('toast.online_again')));
    expect(screen.queryByText(t('common.offline_banner'))).toBeNull();
  });
});

describe('upload field focus (WCAG 2.4.3)', () => {
  it('when the started control unmounts, focus goes to Cancel; when the field is idle again, to the file control', () => {
    const props = { chooseLabel: 'Choose file', accept: '.glb', hint: 'GLB, up to 25 MB', pct: 10, progressText: (p: number) => `Uploading ${p}%`, progressLabel: 'Upload', cancelLabel: 'Cancel upload', onFile: () => undefined, onCancel: () => undefined };
    const ui = (phase: UploadPhase) => <Providers><UploadField {...props} phase={phase} /></Providers>;
    const { rerender } = render(ui('idle'));
    rerender(ui('uploading'));
    expect(screen.getByRole('button', { name: 'Cancel upload' })).toHaveFocus();
    rerender(ui('idle'));
    expect(document.activeElement).toHaveAttribute('type', 'file');
  });
  it('leaves focus alone when the user is elsewhere', () => {
    const props = { chooseLabel: 'Choose file', accept: '.glb', hint: 'h', pct: 0, progressText: (p: number) => `${p}%`, progressLabel: 'Upload', cancelLabel: 'Cancel upload', onFile: () => undefined, onCancel: () => undefined };
    const { rerender } = render(<Providers><button type="button">Elsewhere</button><UploadField {...props} phase="idle" /></Providers>);
    screen.getByRole('button', { name: 'Elsewhere' }).focus();
    rerender(<Providers><button type="button">Elsewhere</button><UploadField {...props} phase="uploading" /></Providers>);
    expect(screen.getByRole('button', { name: 'Elsewhere' })).toHaveFocus();
  });
});

describe('read-only lists and No access', () => {
  it('ReadOnlyList is numbered by default (an <ol>), bulleted when ordered={false}', () => {
    wrap(<><ReadOnlyList label="Steps" value={['One', 'Two']} /><ReadOnlyList label="Notes" value={['A']} ordered={false} /></>);
    expect(screen.getByText('One').closest('ol')).toHaveClass('ro-list', 'ro-num');
    expect(screen.getByText('A').closest('ul')).toHaveClass('ro-list', 'ro-bul');
  });
  it('No access matches the frame: blocked icon, the title inside the card, a way to the dashboard', () => {
    wrap(<AccessDenied area="users" />);
    const card = screen.getByRole('region', { name: t('access.denied_title') });
    expect(card).toHaveClass('empty', 'denied');
    expect(within(card).getByRole('heading', { level: 1 })).toHaveAttribute('data-page-title');
    expect(within(card).getByText(t('access.denied', { area: t('nav.users') }))).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: t('access.go_dashboard') })).toHaveAttribute('href', '/dashboard');
  });
});

describe('copy and assets', () => {
  it('no demo-only or inaccurate strings are used anywhere (Review tools, demo accounts, test files, "no file is read")', () => {
    const used: string[] = [];
    const walk = (d: string) => readdirSync(d).forEach((f) => {
      const p = join(d, f);
      if (statSync(p).isDirectory()) { if (!p.endsWith('/data')) walk(p); return; }
      if (!/\.tsx?$/.test(p)) return;
      const s = readFileSync(p, 'utf8');
      for (const k of ["'anatomy.glb_honest_note'", "'sign_in.mock_note'", "'sign_in.mock_tag'", "'sign_in.demo_note'", "'sidebar.", "'demo_accounts.", "'common.use_test_file'", "'media.demo_note'", "'shell.review_"]) if (s.includes(k)) used.push(`${p}: ${k}`);
    });
    walk(join(ROOT, 'src'));
    expect(used).toEqual([]);
    expect(t('sidebar.upload_scenario_note_web')).not.toMatch(/no file is read/i);
    expect(t('anatomy.glb_file_note')).not.toMatch(/no file is read/i);
  });
  it('the app has an icon (no /favicon.ico 404): the brand favicon set (brand.test.tsx checks the bytes)', () => {
    const svg = readFileSync(join(ROOT, 'src/app/icon.svg'), 'utf8');
    expect(svg).toMatch(/^<svg[^>]+viewBox="0 0 100 100"[^>]+aria-label="workoutIQ"/);
    expect(existsSync(join(ROOT, 'src/app/favicon.ico'))).toBe(true);
    expect(existsSync(join(ROOT, 'src/app/apple-icon.png'))).toBe(true);
  });
  it('no gradient colours in the admin (user 2026-12-26); only the hatched "pending" plate pattern', () => {
    const dirs = ['src/shared/ui/styles', 'src/shared/layout', 'src/app'];
    const css = dirs.flatMap((d) => readdirSync(join(ROOT, d)).filter((f) => f.endsWith('.css') && f !== 'tokens.css').map((f) => readFileSync(join(ROOT, d, f), 'utf8')));
    const found = css.flatMap((c) => c.match(/[a-z-]*gradient\(/g) ?? []);
    expect(found).toEqual(['repeating-linear-gradient(']);
    // SVG gradients too (the dashboard charts had one): the components draw flat fills only
    const svgGradients: string[] = [];
    const walk = (d: string) => readdirSync(d).forEach((f) => {
      const p = join(d, f);
      if (statSync(p).isDirectory()) return walk(p);
      if (p.endsWith('.tsx') && /<(linear|radial)Gradient/.test(readFileSync(p, 'utf8'))) svgGradients.push(p);
    });
    walk(join(ROOT, 'src'));
    expect(svgGradients).toEqual([]);
  });
  it('the selected 3D view is a solid accent pill on every 3D body', () => {
    expect(readFileSync(join(ROOT, 'src/shared/ui/styles/preview.css'), 'utf8')).toMatch(/\.pv-seg button\[aria-pressed="true"\] \{ background: var\(--accent\); color: var\(--on-accent\)/);
    // mesh-name chips in the mapping table are the small size, so Preview + Edit meshes fit beside them at 1440
    expect(readFileSync(join(ROOT, 'src/shared/ui/styles/forms.css'), 'utf8')).toMatch(/\.pchip\.sm \{[^}]*font-size: var\(--fs-cap\)/);
  });
});
