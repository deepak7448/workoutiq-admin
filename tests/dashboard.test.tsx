import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { t, tn } from '@/shared/copy';
import { AuditLogScreen } from '@/features/dashboard/components/AuditLogScreen';
import { DashboardScreen } from '@/features/dashboard/components/DashboardScreen';
import { ATTENTION_ID } from '@/features/dashboard/components/NeedsAttention';
import { actionLabel, actionSentence, auditKind, auditLine, auditWho, targetLabel } from '@/features/dashboard/lib/audit';
import { savedDays } from '@/features/dashboard/lib/dashboard';
import { Providers } from '@/shared/layout/Providers';
import { TopBar } from '@/shared/layout/TopBar';
import { fmtWhen } from '@/shared/lib/format';
import { roleLabel } from '@/shared/lib/people';
import { __setApiForTests, getApi } from '@/shared/lib/api';
import type { AuditRow, DashboardData } from '@/shared/lib/api/types';
import { readJson, STORAGE_KEYS, writeJson } from '@/shared/storage';
import { Trend } from '@/shared/ui/Trend';
import { setMode } from './fake-api/connection';
import { createFakeApi, devSignInAs } from './fake-api/server';
import { ADMIN_DEMO } from './fake-api/data';
import { db, renderScreen } from './helpers/people';
import { choose } from './helpers/choose';

const STAFF = { userId: 'u_1', role: 'support' as const, name: 'Sam P.', email: 'sam.p@example.com' };

/** The fake backend with its dashboard answer changed by `patch`; `calls` records the days asked for. */
function dashboardWith(patch: (d: DashboardData) => DashboardData = (d) => d) {
  const fake = createFakeApi();
  const calls: (number | undefined)[] = [];
  __setApiForTests({ ...fake, dashboard: { get: async (o) => { calls.push(o?.days); return patch(await fake.dashboard.get(o)); } } });
  return calls;
}
const tiles = () => [...document.querySelectorAll<HTMLElement>('.tiles > .tile')];

describe('dashboard', () => {
  it('admin: no welcome line; the system pill, Last updated, one Sample data tag and the four KPI tiles', async () => {
    devSignInAs('admin');
    renderScreen(<DashboardScreen />);
    expect(await screen.findByText(t('dashboard.count_users'))).toBeInTheDocument();
    expect(screen.queryByText(/Welcome back/)).toBeNull();
    expect(screen.getByText(t('dashboard.system_ok')).closest('.tag-ok')).not.toBeNull();
    const when = screen.getByText(/^Last updated: \d{1,2} \w{3} \d{4}, \d\d:\d\d$/);
    expect(when.tagName).toBe('TIME');
    expect(Math.abs(Date.parse(when.getAttribute('datetime') ?? '') - Date.now())).toBeLessThan(60_000);
    expect(document.querySelectorAll('.tag-sample')).toHaveLength(1);
    expect(tiles().map((el) => el.getAttribute('href'))).toEqual(['/users', '/exercises', '/programs', `#${ATTENTION_ID}`]);
    expect(screen.getByText(String(ADMIN_DEMO.users.length))).toBeInTheDocument();
  });

  it('trends: arrow and signed text (never colour alone), the range under them; none when change_pct is null', async () => {
    devSignInAs('admin');
    renderScreen(<DashboardScreen />);
    await screen.findByText(t('dashboard.count_users'));
    const [users, exercises, programs, pending] = tiles();
    expect(users.querySelector('.trend-up')).toHaveTextContent('+6.8%');
    expect(users.querySelector('.trend-up svg')).not.toBeNull();
    expect(users).toHaveTextContent(t('dashboard.trend_note', { days: 14 }));
    expect(exercises.querySelector('.trend-down')).toHaveTextContent('-2.5%');
    expect(exercises.querySelector('.trend-down svg')).not.toBeNull();
    expect(programs.querySelector('.trend')).toBeNull();
    expect(pending.querySelector('.trend')).toBeNull();
  });

  it('Trend: up, down and flat', () => {
    const { container, rerender } = renderScreen(<Trend pct={3} note="vs. x" />);
    expect(container.querySelector('.trend-up')).toHaveTextContent('+3%vs. x');
    rerender(<Providers><Trend pct={-0.25} note="vs. x" /></Providers>);
    expect(container.querySelector('.trend-down')).toHaveTextContent('-0.3%');
    rerender(<Providers><Trend pct={0} note="vs. x" /></Providers>);
    expect(container.querySelector('.trend-flat')).toHaveTextContent('0%');
    expect(container.querySelector('.trend-flat svg')).toBeNull();
  });

  it('Pending tasks is the Needs attention rows added up; a row at 0 is left out', async () => {
    devSignInAs('admin');
    dashboardWith((d) => ({ ...d, attention: { missing_media: 12, drafts: 0, open_reports: 2 } }));
    renderScreen(<DashboardScreen />);
    await screen.findByText(t('dashboard.count_users'));
    expect(tiles()[3]).toHaveTextContent(`${t('dashboard.kpi_pending')}14`);
    const card = screen.getByRole('region', { name: t('dashboard.attention_title') });
    expect(within(card).getByText(tn('dashboard.attention_count', 14))).toBeInTheDocument();
    const rows = within(card).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent(tn('dashboard.attention_media', 12));
    expect(within(rows[0]).getByRole('link', { name: t('dashboard.attention_review_sr', { item: tn('dashboard.attention_media', 12) }) })).toHaveAttribute('href', '/media');
    expect(within(rows[1]).getByRole('link')).toHaveAttribute('href', '/reports');
    expect(card).not.toHaveTextContent(tn('dashboard.attention_drafts', 0));
  });

  it('Needs attention by role: a content editor gets no reports row (no reports.view) and drafts open the Draft filter', async () => {
    devSignInAs('content_editor');
    dashboardWith((d) => ({ ...d, attention: { missing_media: 1, drafts: 3, open_reports: 2 } }));
    renderScreen(<DashboardScreen />);
    const card = await screen.findByRole('region', { name: t('dashboard.attention_title') });
    expect(within(card).getAllByRole('listitem')).toHaveLength(2);
    expect(card).toHaveTextContent(tn('dashboard.attention_media', 1));
    expect(within(card).getAllByRole('link')[1]).toHaveAttribute('href', '/exercises?status=draft');
    expect(card).not.toHaveTextContent(tn('dashboard.attention_reports', 2));
    expect(tiles()[3]).toHaveTextContent(`${t('dashboard.kpi_pending')}4`);
  });

  it('nothing to do: one empty line and no count tag', async () => {
    devSignInAs('admin');
    dashboardWith((d) => ({ ...d, attention: { missing_media: 0, drafts: 0, open_reports: 0 } }));
    renderScreen(<DashboardScreen />);
    const card = await screen.findByRole('region', { name: t('dashboard.attention_title') });
    expect(within(card).getByText(t('dashboard.attention_empty'))).toBeInTheDocument();
    expect(card.querySelector('.tag')).toBeNull();
  });

  it.each([
    ['admin', ['/exercises/new', '/programs/new', '/muscles', '/nutrition', '/featured', '/config']],
    ['content_editor', ['/exercises/new', '/programs/new', '/muscles', '/nutrition', '/featured']],
    ['support', []],
  ] as const)('%s: Quick actions only for what the role can do (no Add user: there is no page for it)', async (role, hrefs) => {
    devSignInAs(role);
    renderScreen(<DashboardScreen />);
    await screen.findByText(t('dashboard.count_users'));
    const card = screen.queryByRole('region', { name: t('dashboard.quick_title') });
    if (!hrefs.length) { expect(card).toBeNull(); return; }
    expect(within(card as HTMLElement).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([...hrefs]);
  });

  it('the range select refetches with ?days= and is remembered per browser', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    const calls = dashboardWith();
    renderScreen(<DashboardScreen />);
    await screen.findByText(t('dashboard.count_users'));
    const select = screen.getByRole('combobox', { name: t('dashboard.range_label') });
    expect(select).toHaveTextContent(t('dashboard.range_option', { days: 14 }));
    await choose(user, select, t('dashboard.range_option', { days: 30 }));
    await waitFor(() => expect(calls).toEqual([14, 30]));
    expect(await screen.findAllByText(t('dashboard.trend_note', { days: 30 }))).not.toHaveLength(0);
    expect(readJson(STORAGE_KEYS.dashboardDays)).toBe(30);
  });

  it('a saved range is untrusted: only 7, 14, 30 or 90 is used', () => {
    writeJson(STORAGE_KEYS.dashboardDays, 7);
    expect(savedDays()).toBe(7);
    writeJson(STORAGE_KEYS.dashboardDays, '30');
    expect(savedDays()).toBe(14);
    writeJson(STORAGE_KEYS.dashboardDays, 5000);
    expect(savedDays()).toBe(14);
  });

  it('admin: three recent changes with "by {who} • {when}" and View all; view-only user.view rows are left out', async () => {
    devSignInAs('admin');
    const fake = createFakeApi();
    const real = await fake.dashboard.get();
    const viewed: AuditRow = { ...real.recent[0], id: 'a_view', action: 'user.view', target: { type: 'user', id: 'u_002' } };
    __setApiForTests({ ...fake, dashboard: { get: async () => ({ ...real, recent: [viewed, ...real.recent] }) } });
    renderScreen(<DashboardScreen />);
    const recent = await screen.findByRole('list', { name: t('dashboard.recent_changes_title') });
    const items = within(recent).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(recent).not.toHaveTextContent(actionLabel('user.view'));
    const first = real.recent[0];
    expect(items[0].querySelector('b')?.textContent?.toLowerCase()).toBe(actionSentence(first).toLowerCase());
    expect(items[0]).toHaveTextContent(t('dashboard.recent_by', { who: auditWho(first), when: fmtWhen(first.when) }));
    expect(items[0].querySelector('.ico-tile svg')).not.toBeNull();
    expect(screen.getByRole('link', { name: t('dashboard.recent_changes_view_all') })).toHaveAttribute('href', '/dashboard/audit');
  });

  it('content_editor (no audit.view): no Recent changes card; the server sends no changes', async () => {
    devSignInAs('content_editor');
    renderScreen(<DashboardScreen />);
    expect(await screen.findByText(t('dashboard.count_users'))).toBeInTheDocument();
    expect(screen.queryByText(t('dashboard.recent_changes_title'))).toBeNull();
    expect((await getApi().dashboard.get()).recent).toEqual([]);
  });

  it('no changes yet: the shared empty state in the card', async () => {
    devSignInAs('admin');
    dashboardWith((d) => ({ ...d, recent: [] }));
    renderScreen(<DashboardScreen />);
    const empty = await screen.findByText(t('dashboard.recent_changes_empty'));
    expect(empty.closest('.card .empty')?.querySelector('.ico-tile svg')).not.toBeNull();
  });

  it('Content overview counts and System status; no Last backup row (the server has no backup data)', async () => {
    devSignInAs('admin');
    renderScreen(<DashboardScreen />);
    const content = await screen.findByRole('region', { name: t('dashboard.content_title') });
    expect(within(content).getAllByRole('listitem')).toHaveLength(5);
    expect(content).toHaveTextContent(`${db().foods.length}${t('dashboard.count_foods')}`);
    const status = screen.getByRole('region', { name: t('dashboard.status_title') });
    expect(status).toHaveTextContent(t('dashboard.status_all_ok'));
    expect(within(status).getByRole('row', { name: new RegExp(t('dashboard.status_api')) })).toHaveTextContent(t('dashboard.status_api_ok'));
    expect(within(status).getByRole('row', { name: new RegExp(t('dashboard.status_db')) })).toHaveTextContent(t('dashboard.status_db_ok'));
    expect(within(status).getAllByRole('row')).toHaveLength(2);
    expect(document.body).not.toHaveTextContent(/backup/i);
  });

  it('database not reached: the header pill and the status card say so', async () => {
    devSignInAs('admin');
    dashboardWith((d) => ({ ...d, system: { database: 'error' } }));
    renderScreen(<DashboardScreen />);
    const status = await screen.findByRole('region', { name: t('dashboard.status_title') });
    expect(status).toHaveTextContent(t('dashboard.status_db_down'));
    expect(status).toHaveTextContent(t('dashboard.status_issue'));
    expect(screen.getByText(t('dashboard.system_issue'))).toBeInTheDocument();
    expect(screen.queryByText(t('dashboard.system_ok'))).toBeNull();
  });

  it('charts load lazily: total and trend in the head, the plot under it', async () => {
    devSignInAs('admin');
    renderScreen(<DashboardScreen />);
    const fig = await screen.findByRole('img', { name: new RegExp(t('dashboard.chart_dau_title')) }, { timeout: 3000 });
    expect(fig.getAttribute('aria-label')).toContain(t('common.sample_tag_sr'));
    const card = fig.closest('.card') as HTMLElement;
    expect(card).toHaveTextContent(t('dashboard.chart_dau_lead', { days: 14 }));
    expect(card.querySelector('.chart-sum .trend-up')).toHaveTextContent('+8.9%');
    // both cards are built the same way: total + trend in the head, then the plot; no view switch (user mockup)
    const cards = [...document.querySelectorAll('.chart')];
    expect(cards).toHaveLength(2);
    for (const c of cards) {
      expect([...c.children].map((el) => el.getAttribute('class'))).toEqual(['card-head', 'chart-plot']);
      expect(c.querySelector('.card-head .chart-sum .big')).not.toBeNull();
      expect(c.querySelector('[role="tablist"]')).toBeNull();
    }
  });

  it('real numbers (the server sends sample: false): no Sample data tag, and the charts don\'t call them sample data', async () => {
    devSignInAs('admin');
    dashboardWith((d) => ({ ...d, sample: false }));
    renderScreen(<DashboardScreen />);
    const fig = await screen.findByRole('img', { name: new RegExp(t('dashboard.chart_dau_title')) }, { timeout: 3000 });
    expect(fig.getAttribute('aria-label')).not.toContain(t('common.sample_tag_sr'));
    expect(document.querySelector('.tag-sample')).toBeNull();
  });

  it('offline: the area error with Retry; the range select stays', async () => {
    devSignInAs('admin');
    setMode('offline');
    renderScreen(<DashboardScreen />);
    expect(await screen.findByRole('button', { name: t('common.retry') })).toBeInTheDocument();
    expect(document.querySelector('.st-err')).toHaveTextContent(t('dashboard.error_offline'));
    expect(screen.getByLabelText(t('dashboard.range_label'))).toBeInTheDocument();
  });

  it('the fake answers like the server: an unknown range is a 422', async () => {
    devSignInAs('admin');
    await expect(getApi().dashboard.get({ days: 5 as never })).rejects.toMatchObject({ kind: 'validation' });
  });
});

describe('audit log', () => {
  it('four columns; a report is named by type + reporter, never its id; config by its setting name', async () => {
    devSignInAs('support');
    renderScreen(<><TopBar me={STAFF} onMenu={() => undefined} menuOpen={false} /><AuditLogScreen /></>);
    const table = await screen.findByRole('table', { name: t('audit_log.title') });
    expect(within(table).getAllByRole('columnheader')).toHaveLength(4);
    expect(table).not.toHaveTextContent(/r_0\d\d/);
    expect(table).toHaveTextContent(t('dashboard.audit_target_report', { type: t('reports.type_content_error'), name: 'Kiara D.' }).split(' from ')[0]);
    expect(table).toHaveTextContent(t('config.min_version_title'));
    expect(screen.getByRole('link', { name: t('nav.dashboard') })).toHaveAttribute('href', '/dashboard');
  });
  it('content_editor (no audit.view): not-allowed state, and the API refuses the log', async () => {
    devSignInAs('content_editor');
    renderScreen(<AuditLogScreen />);
    expect(screen.getByRole('heading', { name: t('access.denied_title') })).toBeInTheDocument();
    expect(screen.getByText(t('access.denied', { area: t('nav.audit') }))).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
    await expect(getApi().audit.list()).rejects.toMatchObject({ kind: 'forbidden' });
  });
  it('admin sees the log too', async () => {
    devSignInAs('admin');
    renderScreen(<AuditLogScreen />);
    expect(await screen.findByRole('table', { name: t('audit_log.title') })).toBeInTheDocument();
  });
  it('empty log: one line and the way back', async () => {
    devSignInAs('admin');
    db().audit = [];
    renderScreen(<AuditLogScreen />);
    expect(await screen.findByText(t('audit_log.empty_title'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t('audit_log.empty_action') })).toHaveAttribute('href', '/dashboard');
  });
  it('a new change shows up at the top', async () => {
    devSignInAs('admin');
    renderScreen(<AuditLogScreen />);
    await screen.findByRole('table', { name: t('audit_log.title') });
    const { getApi } = await import('@/shared/lib/api');
    await act(async () => { await getApi().users.setStatus('u_002', 'suspended'); });
    await waitFor(() => expect(screen.getAllByRole('row')[1]).toHaveTextContent(`${t('dashboard.audit_actions.user.suspend' as never)} ${t('dashboard.audit_target_user')}`));
  });
});

describe('audit lines', () => {
  const base: AuditRow = { id: 'a', who: 'u_022', who_name: 'Meera K.', role: 'admin', action: 'anatomy.publish', target: { type: 'anatomy', id: 'male', version: 3 }, when: '2026-12-06T10:00:00+05:30', target_name: null };
  it('anatomy targets name the model and version', () => {
    expect(targetLabel(base)).toBe(t('dashboard.audit_target_version', { version: 3 }));
    expect(auditLine(base)).toContain('Meera K. (Admin)');
  });
  it('config changes read the same with the server\'s names (config.set / configuration) and the older demo ones', () => {
    const server = { ...base, action: 'config.set', target: { type: 'configuration', id: 'image_sizes' } };
    const older = { ...base, action: 'config.edit', target: { type: 'config', id: 'min_app_version' } };
    expect(auditLine(server)).toBe(t('dashboard.audit_line', { name: 'Meera K.', role: t('top_bar.role_admin'), action: t('dashboard.audit_actions.config.set' as never), target: t('config.image_sizes_title') }));
    expect(auditLine(older)).toContain(`${t('dashboard.audit_actions.config.edit' as never)} ${t('config.min_version_title')}`);
  });
  it('an unknown action shows its id instead of failing', () => {
    expect(auditLine({ ...base, action: 'x.unknown' })).toContain('x.unknown');
  });
  // An app user's own change read "Staff member (no name set) (User) google.link an app user" (2026-12-24).
  it('a person changing their own account reads as one plain sentence, an app user never named', () => {
    const own: AuditRow = { ...base, who: 'u_9', who_name: null, role: 'user', action: 'google.link', target: { type: 'user', id: 'u_9' } };
    expect(auditLine(own)).toBe('An app user linked a Google account');
    expect(actionSentence(own)).toBe('linked a Google account');
    const staff: AuditRow = { ...base, who: 'u_2', who_name: 'Meera K.', role: 'admin', action: 'password.change', target: { type: 'user', id: 'u_2' } };
    expect(auditLine(staff)).toBe(`Meera K. (${t('top_bar.role_admin')}) changed their password`);
    expect(auditLine({ ...staff, target: { type: 'user', id: 'u_3' } })).toContain(t('dashboard.audit_target_user'));
  });
  // The page crashed on a change made by a script (create_staff, seed --set): the server sends role 'system' (2026-12-24).
  it('a change by a server task or script reads "System …" with no role, and the role column says System', () => {
    const system: AuditRow = { ...base, who: null, who_name: null, role: 'system', action: 'staff.create', target: { type: 'user', id: 'u_1' } };
    expect(auditLine(system)).toBe(t('dashboard.audit_line_system', { name: t('common.system'), action: actionLabel('staff.create'), target: t('dashboard.audit_target_staff') }));
    expect(auditLine(system)).toBe('System added a staff account');
    expect(roleLabel('system')).toBe(t('common.system'));
    expect(roleLabel('owner' as never)).toBe('owner');
  });
  it('the kind of a change (its dashboard tag and icon) from the target and the action', () => {
    const kind = (action: string, target: AuditRow['target']) => auditKind({ ...base, action, target });
    expect(kind('staff.create', { type: 'user', id: 'u_1' })).toEqual({ kind: 'staff', icon: 'person_add' });
    expect(kind('user.suspend', { type: 'user', id: 'u_1' })).toEqual({ kind: 'user', icon: 'person' });
    expect(kind('google.link', { type: 'user', id: 'u_1' })).toEqual({ kind: 'user', icon: 'link' });
    expect(kind('config.set', { type: 'configuration', id: 'image_sizes' })).toEqual({ kind: 'config', icon: 'settings' });
    expect(kind('config.edit', { type: 'config', id: 'min_app_version' }).kind).toBe('config');
    expect(kind('report.status', { type: 'report', id: 'r_1' })).toEqual({ kind: 'report', icon: 'flag' });
    expect(kind('anatomy.publish', { type: 'anatomy', id: 'male', version: 3 })).toEqual({ kind: 'anatomy', icon: 'view_in_ar' });
    expect(kind('exercise.publish', { type: 'exercise', id: 'e_1' })).toEqual({ kind: 'content', icon: 'fitness_center' });
    expect(kind('mapping.edit', { type: 'exercise', id: 'e_1' })).toEqual({ kind: 'content', icon: 'workflow' });
    expect(kind('food.edit', { type: 'food', id: 'f_1' })).toEqual({ kind: 'content', icon: 'restaurant' });
    expect(kind('x.unknown', { type: 'thing', id: 'x' })).toEqual({ kind: 'content', icon: 'edit_note' });
  });
});
