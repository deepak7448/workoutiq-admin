/* Shared UI and shell fixes from the design / a11y review: chart toggle icon size, one card title, sign-in demo
   accounts, pagination focus, table options, radiogroup keys, breadcrumbs back arrow, title + tags on one line,
   per-record document titles, the Back online toast, upload focus, read-only lists, No access frame, copy. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AccessDenied } from '@/features/auth/components/AccessDenied';
import { SignInForm } from '@/features/auth/components/SignInForm';
import { t } from '@/shared/copy';
import { DEMO_AUTH } from '@/shared/data';
import { AdminShell } from '@/shared/layout/AdminShell';
import { PageHeader } from '@/shared/layout/PageHeader';
import { Providers } from '@/shared/layout/Providers';
import { setMode } from '@/shared/lib/api/connection';
import { devSignInAs } from '@/shared/lib/api/mock/server';
import { requestTitleFocus } from '@/shared/lib/focus';
import { BarChart } from '@/shared/ui/BarChart';
import { Card } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { ReadOnlyList } from '@/shared/ui/ListField';
import { SegmentedControl } from '@/shared/ui/Tabs';
import { UploadField, type UploadPhase } from '@/shared/ui/UploadField';
import { toasts } from './helpers/people';
import { nav } from './helpers/next';

const ROOT = join(__dirname, '..');
const wrap = (ui: React.ReactNode) => render(<Providers><div data-app-root>{ui}</div></Providers>);

describe('dashboard chart (blocker: the toggle icon blew up to the card width)', () => {
  it('only the plot svg scales; the toggle icon keeps its .ico size', async () => {
    const user = userEvent.setup();
    wrap(<BarChart id="c" title="Daily active users" axisLabel="Users" points={[{ date: '2026-12-01', value: 3 }, { date: '2026-12-02', value: 5 }]} />);
    const plot = screen.getByRole('img', { name: /Daily active users/ });
    expect(plot).toHaveClass('chart-svg');
    const toggle = screen.getByRole('button', { name: t('dashboard.chart_table_toggle') });
    expect(toggle).toHaveClass('btn-sm');
    const ico = toggle.querySelector('svg');
    expect(ico).toHaveClass('ico');
    expect(ico).not.toHaveClass('chart-svg');
    // the stylesheet must not size every svg in a chart card (that matched the icon)
    const css = readFileSync(join(ROOT, 'src/shared/ui/ui.css'), 'utf8');
    expect(css).not.toMatch(/\.chart\s+svg\b/);
    expect(css).toMatch(/\.chart > \.chart-svg \{[^}]*width: 100%/);
    expect(screen.getByRole('heading', { level: 2, name: 'Daily active users' })).toHaveClass('card-title');
    await user.click(toggle);
    expect(screen.getByRole('table', { name: 'Daily active users' })).toBeInTheDocument();
  });
});

describe('cards', () => {
  it('Card titles use the one shared card-title (h2, or h3 .sub when nested)', () => {
    wrap(<><Card title="Recent changes" titleId="rc"><p>x</p></Card><Card title="Day A" titleLevel={3}><p>y</p></Card></>);
    expect(screen.getByRole('heading', { level: 2, name: 'Recent changes' })).toHaveClass('card-title');
    expect(screen.getByRole('region', { name: 'Recent changes' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Day A' })).toHaveClass('card-title', 'sub');
  });
  it('no feature renders a card heading with the old ad-hoc h2.h3 / h2.h2 classes', () => {
    const offenders: string[] = [];
    const walk = (d: string) => readdirSync(d).forEach((f) => {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith('.tsx') && /<h2 className="h[23]"/.test(readFileSync(p, 'utf8'))) offenders.push(p);
    });
    walk(join(ROOT, 'src/features'));
    // the program form's "Routines" is a section heading inside the form, not a card title
    expect(offenders.map((p) => p.replace(ROOT, ''))).toEqual(['/src/features/programs/components/ProgramForm.tsx']);
  });
});

describe('sign-in (demo build)', () => {
  it('lists the demo staff accounts with the labelled demo password; Use this account fills the form', async () => {
    const user = userEvent.setup();
    render(<Providers><SignInForm /></Providers>);
    expect(screen.getByText(t('sign_in.demo_note'))).toBeInTheDocument();
    expect(screen.queryByText(t('sign_in.mock_note'))).toBeNull();
    const box = await screen.findByRole('region', { name: t('demo_accounts.title') });
    expect(within(box).getByText('meera.k@example.com')).toBeInTheDocument();
    expect(within(box).getByText('rohan.d@example.com')).toBeInTheDocument();
    expect(within(box).getByText('fatima.a@example.com')).toBeInTheDocument();
    expect(within(box).getByText(t('demo_accounts.password_line', { pw: DEMO_AUTH.demo_password }))).toBeInTheDocument();
    await user.click(within(box).getByRole('button', { name: t('demo_accounts.use_label', { role: t('top_bar.role_support'), email: 'fatima.a@example.com' }) }));
    expect(screen.getByLabelText(t('sign_in.email_label'))).toHaveValue('fatima.a@example.com');
    expect(screen.getByLabelText(t('sign_in.password_label'))).toHaveValue(DEMO_AUTH.demo_password);
    expect(screen.getByRole('button', { name: t('sign_in.submit') })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: t('sign_in.submit') }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/dashboard'));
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
    expect(screen.getByText(t('pagination.page_of', { page: 2, pages: 2 }))).toBeInTheDocument();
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

describe('segmented control (radiogroup)', () => {
  it('one tab stop and arrow keys move + select', async () => {
    const user = userEvent.setup();
    function H() { const [v, setV] = useState('male'); return <SegmentedControl label="Body model" value={v} onChange={setV} options={[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }]} />; }
    wrap(<H />);
    const male = screen.getByRole('radio', { name: 'Male' });
    const female = screen.getByRole('radio', { name: 'Female' });
    expect(male).toHaveAttribute('tabindex', '0');
    expect(female).toHaveAttribute('tabindex', '-1');
    male.focus();
    await user.keyboard('{ArrowRight}');
    expect(female).toHaveFocus();
    expect(female).toHaveAttribute('aria-checked', 'true');
    await user.keyboard('{ArrowUp}');
    expect(male).toHaveFocus();
  });
});

describe('page header', () => {
  it('tags sit on the title line; the parent crumb is the back arrow; detail pages name the record in the browser title', () => {
    const before = document.title;
    const { unmount } = wrap(<PageHeader title="Edit Flat bench press" crumbs={[{ label: 'Exercises', href: '/exercises' }, { label: 'Edit Flat bench press' }]} tags={<span className="tag">Published</span>} />);
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.parentElement).toHaveClass('ph-title');
    expect(h1.parentElement).toHaveTextContent('Published');
    const back = screen.getByRole('link', { name: 'Exercises' });
    expect(back).toHaveClass('crumb-back');
    expect(back.querySelector('svg')).not.toBeNull();
    expect(document.title).toBe(`Edit Flat bench press · Exercises · ${t('common.app_name')}`);
    unmount();
    expect(document.title).toBe(before);
  });
});

describe('connection toasts (Review tools)', () => {
  it('Offline -> Server error says nothing about saves; Offline -> Normal says Back online', async () => {
    devSignInAs('admin');
    nav.path = '/dashboard';
    render(<Providers><AdminShell><h1 data-page-title tabIndex={-1}>x</h1></AdminShell></Providers>);
    act(() => setMode('offline'));
    act(() => setMode('server_error'));
    expect(toasts()).not.toContain(t('toast.online_again'));
    act(() => setMode('offline'));
    act(() => setMode('normal'));
    await waitFor(() => expect(toasts()).toContain(t('toast.online_again')));
  });
});

describe('upload field focus (WCAG 2.4.3)', () => {
  it('when the started control unmounts, focus goes to Cancel; when the field is idle again, to the file control', () => {
    const props = { chooseLabel: 'Choose file', accept: '.glb', hint: 'GLB, up to 50 MB', pct: 10, progressText: (p: number) => `Uploading ${p}%`, progressLabel: 'Upload', cancelLabel: 'Cancel upload', onFile: () => undefined, onCancel: () => undefined };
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
  it('the inaccurate "no file is read" strings are not used anywhere; the web app uses the accurate _web / _file ones', () => {
    const used: string[] = [];
    const walk = (d: string) => readdirSync(d).forEach((f) => {
      const p = join(d, f);
      if (statSync(p).isDirectory()) { if (!p.endsWith('/data')) walk(p); return; }
      if (!/\.tsx?$/.test(p)) return;
      const s = readFileSync(p, 'utf8');
      for (const k of ["'anatomy.glb_honest_note'", "'sidebar.upload_scenario_note'", "'sign_in.mock_note'"]) if (s.includes(k)) used.push(`${p}: ${k}`);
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
  it('the mapping role card stretches its pick list (shared pick-row)', () => {
    const css = readFileSync(join(ROOT, 'src/shared/ui/styles/catalog.css'), 'utf8');
    expect(css).toMatch(/\.pick-row > \.fld \{ flex: 1; \}/);
    // mesh-name chips in the mapping table are the small size, so Preview + Edit meshes fit beside them at 1440
    expect(readFileSync(join(ROOT, 'src/shared/ui/ui.css'), 'utf8')).toMatch(/\.pchip\.sm \{[^}]*font-size: var\(--fs-cap\)/);
  });
});
