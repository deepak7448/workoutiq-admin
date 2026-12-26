/* The top bar from the user's mockup (2026-12-25): Search (⌘K / Ctrl+K, grouped hits, keyboard), the notifications
   bell (unread count, panel, "seen"), the side nav's version card, and the stat tiles over the other lists. */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReportsScreen } from '@/features/reports/components/ReportsScreen';
import { t, tn } from '@/shared/copy';
import { getApi } from '@/shared/lib/api';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { SideNav } from '@/shared/layout/SideNav';
import { TopBar } from '@/shared/layout/TopBar';
import type { StaffRole } from '@/shared/types/data';
import { ADMIN_DEMO } from './fake-api/data';
import { devSignInAs } from './fake-api/server';
import { getDb } from './fake-api/store';
import { nav } from './helpers/next';

const showTopBar = (role: StaffRole = 'admin') => {
  const me = devSignInAs(role)!;
  render(<Providers><TopBar me={me} onMenu={() => undefined} menuOpen={false} /></Providers>);
};
const bell = () => screen.getByRole('button', { name: /^Notifications/ });

describe('search', () => {
  it('Ctrl+K opens it; hits come grouped by type; ↓ and Enter open the hit\'s page', async () => {
    const user = userEvent.setup();
    showTopBar();
    await user.keyboard('{Control>}k{/Control}');
    const dlg = screen.getByRole('dialog', { name: t('top_bar.search_title') });
    const box = within(dlg).getByRole('combobox', { name: t('top_bar.search_label') });
    expect(box).toHaveFocus();
    expect(dlg).toHaveTextContent(t('top_bar.search_hint'));
    await user.type(box, 'bench');
    const list = within(dlg).getByRole('listbox');
    await within(list).findAllByRole('option');
    expect(within(list).getByRole('group', { name: t('nav.exercises') })).toBeInTheDocument();
    const options = within(list).getAllByRole('option');
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    expect(box).toHaveAttribute('aria-activedescendant', options[0].id);
    await user.keyboard('{ArrowDown}');
    expect(box).toHaveAttribute('aria-activedescendant', options[1].id);
    const second = options[1].firstChild!.textContent;
    const id = getDb().exercises.find((e) => e.name === second)!.id;
    await user.keyboard('{Enter}');
    expect(nav.push).toHaveBeenCalledWith(`/exercises/${id}`);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('the button opens it and Escape closes it', async () => {
    const user = userEvent.setup();
    showTopBar('support');
    await user.click(screen.getByRole('button', { name: t('top_bar.search_placeholder') }));
    expect(screen.getByRole('dialog', { name: t('top_bar.search_title') })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('Ctrl+K does nothing while another dialog is open', async () => {
    const user = userEvent.setup();
    showTopBar();
    const other = document.createElement('div');
    other.setAttribute('aria-modal', 'true');
    document.body.append(other);
    await user.keyboard('{Control>}k{/Control}');
    expect(screen.queryByRole('dialog', { name: t('top_bar.search_title') })).toBeNull();
    other.remove();
  });
  it('the server: 2–80 characters, else 422 on q; up to 5 hits per type', async () => {
    devSignInAs('admin');
    await expect(getApi().search('a')).rejects.toMatchObject({ kind: 'validation', fields: { q: expect.anything() } });
    const hits = await getApi().search('press');
    expect(hits.filter((h) => h.type === 'exercise').length).toBeLessThanOrEqual(5);
  });
});

describe('notifications', () => {
  it('the bell names the unread count; opening the panel lists them and marks them seen', async () => {
    const user = userEvent.setup();
    showTopBar();
    const n = ADMIN_DEMO.reports.items.length;
    await waitFor(() => expect(bell()).toHaveAccessibleName(tn('top_bar.notifications_unread', n)));
    expect(document.querySelector('.notif-count')).toHaveTextContent('9+');
    await user.click(bell());
    const panel = screen.getByRole('region', { name: t('top_bar.notifications') });
    const first = ADMIN_DEMO.reports.items[0];
    const link = within(panel).getAllByRole('link')[0];
    expect(link).toHaveAttribute('href', `/reports/${first.id}`);
    expect(link).toHaveTextContent(t('top_bar.notif_unread_sr'));
    await waitFor(() => expect(bell()).toHaveAccessibleName(t('top_bar.notifications')));
    expect(document.querySelector('.notif-count')).toBeNull();
    expect(getDb().notificationsSeen[devSignInAs('admin')!.userId]).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: t('top_bar.notifications') })).toBeNull();
    expect(bell()).toHaveFocus();
  });
  it('a refused video opens its media page and says why; nothing at all shows the empty line', async () => {
    const user = userEvent.setup();
    const db = getDb();
    db.reports = [];
    showTopBar('content_editor');
    await user.click(bell());
    expect(await screen.findByText(t('top_bar.notif_empty'))).toBeInTheDocument();
    await user.click(bell());
    const me = devSignInAs('content_editor')!;
    db.videoChecks.push({ id: 'vc_1', exercise_id: db.exercises[0].id, by: me.userId, at: new Date().toISOString(), reason: 'video_too_long' });
    await getApi().exercises.update(db.exercises[1].id, (await import('@/shared/lib/domain/content')).exerciseToInput(db.exercises[1])); // any change re-reads
    await user.click(bell());
    const link = await screen.findByRole('link', { name: new RegExp(t('top_bar.notif_video_rejected', { name: db.exercises[0].name }).replace(/[()]/g, '.')) });
    expect(link).toHaveAttribute('href', `/media/${db.exercises[0].id}`);
    expect(link).toHaveTextContent(t('media.error_video_too_long_short'));
  });
});

describe('side nav version card', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('shows the build\'s version; none without one', () => {
    vi.stubEnv('APP_VERSION', '0.1.0');
    const { unmount } = render(<Providers><SideNav role="admin" /></Providers>);
    expect(screen.getByText(t('shell.version', { version: '0.1.0' }))).toBeInTheDocument();
    unmount();
    vi.stubEnv('APP_VERSION', '');
    render(<Providers><SideNav role="admin" /></Providers>);
    expect(screen.queryByText(/Version/)).toBeNull();
  });
});

describe('stat tiles on the other lists', () => {
  it('User reports: open, assigned to me, resolved in the last 7 days', async () => {
    devSignInAs('admin');
    nav.path = '/reports';
    render(<Providers><AdminShell><ReportsScreen /></AdminShell></Providers>);
    const open = ADMIN_DEMO.reports.items.filter((r) => r.status === 'open').length;
    await waitFor(() => expect(document.querySelector('.list-tiles .tile')).not.toBeNull());
    const tile = within(document.querySelector('.list-tiles') as HTMLElement).getByText(t('reports.tile_open'));
    await waitFor(() => expect(tile.nextSibling).toHaveTextContent(String(open)));
    expect(screen.getByText(t('reports.tile_assigned_to_me'))).toBeInTheDocument();
  });
  it('the summaries count what the lists hold', async () => {
    devSignInAs('admin');
    const db = getDb();
    expect(await getApi().programs.summary()).toEqual({ total: db.programs.length, published: db.programs.length, draft: 0, premium: db.programs.filter((p) => p.access === 'premium').length });
    expect((await getApi().foods.summary()).total).toBe(db.foods.length);
    expect((await getApi().users.summary()).total).toBe(db.users.length);
  });
});
