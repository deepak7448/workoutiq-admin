import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { t } from '@/shared/copy';
import { AuditLogScreen } from '@/features/dashboard/components/AuditLogScreen';
import { DashboardScreen } from '@/features/dashboard/components/DashboardScreen';
import { actionLabel, actionSentence, auditKind, auditLine, targetLabel } from '@/features/dashboard/lib/audit';
import { TopBar } from '@/shared/layout/TopBar';
import { roleLabel } from '@/shared/lib/people';
import { __setApiForTests, getApi } from '@/shared/lib/api';
import type { AuditRow } from '@/shared/lib/api/types';
import { setMode } from './fake-api/connection';
import { createFakeApi, devSignInAs } from './fake-api/server';
import { ADMIN_DEMO } from './fake-api/data';
import { db, renderScreen } from './helpers/people';

const STAFF = { userId: 'u_1', role: 'support' as const, name: 'Sam P.', email: 'sam.p@example.com' };

describe('dashboard', () => {
  it.each(['admin', 'support'] as const)('%s: KPI tiles, the week line, one Sample data tag, recent changes and the link to All changes', async (role) => {
    devSignInAs(role);
    renderScreen(<DashboardScreen />);
    expect(await screen.findByText(t('dashboard.kpi_users'))).toBeInTheDocument();
    expect(screen.getByText(String(ADMIN_DEMO.users.length))).toBeInTheDocument();
    expect(screen.getAllByText(t('dashboard.week_range', { start: '30 Nov 2026', end: '6 Dec 2026' })).length).toBeGreaterThan(0);
    expect(document.querySelectorAll('.tag-sample')).toHaveLength(1);
    const recent = screen.getByRole('list', { name: t('dashboard.recent_changes_title') });
    expect(within(recent).getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getByRole('link', { name: t('dashboard.recent_changes_view_all') })).toHaveAttribute('href', '/dashboard/audit');
    expect(screen.getByText(t('dashboard.lead'))).toBeInTheDocument();
    expect(screen.getByText(t('dashboard.recent_changes_lead'))).toBeInTheDocument();
    // each change: its kind icon, the time and a flat kind tag (not a button)
    for (const li of within(recent).getAllByRole('listitem')) {
      expect(li.querySelector('.ico-tile svg')).not.toBeNull();
      expect(li.querySelector('.tag')).not.toBeNull();
    }
    expect(within(recent).queryAllByRole('button')).toEqual([]);
    // the who of each line is bold (user mockup 2026-12-24)
    expect(within(recent).getAllByRole('listitem')[0].querySelector('b')?.textContent).toBe('Rohan D. (Content editor)');
    // four KPI icons in tinted squares, and no made-up trend or sparkline
    expect(document.querySelectorAll('.tile .ico-tile')).toHaveLength(4);
    expect(document.querySelector('.tile svg:not(.ico)')).toBeNull();
  });
  it('content_editor (no audit.view): no Recent changes card or All changes link; the server sends no changes', async () => {
    devSignInAs('content_editor');
    renderScreen(<DashboardScreen />);
    expect(await screen.findByText(t('dashboard.kpi_users'))).toBeInTheDocument();
    expect(screen.queryByText(t('dashboard.recent_changes_title'))).toBeNull();
    expect(screen.queryByRole('link', { name: t('dashboard.recent_changes_view_all') })).toBeNull();
    expect((await getApi().dashboard.get()).recent).toEqual([]);
  });
  it('charts load lazily and switch to a table', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<DashboardScreen />);
    const fig = await screen.findByRole('img', { name: new RegExp(t('dashboard.chart_dau_title')) }, { timeout: 3000 });
    expect(fig.getAttribute('aria-label')).toContain(t('common.sample_tag_sr'));
    await user.click(screen.getAllByRole('tab', { name: t('dashboard.chart_tab_table') })[0]);
    expect(screen.getByRole('table', { name: t('dashboard.chart_dau_title') })).toBeInTheDocument();
  });
  it('real numbers (the server sends sample: false): no Sample data tag, and the charts don\'t call them sample data', async () => {
    devSignInAs('admin');
    const fake = createFakeApi();
    __setApiForTests({ ...fake, dashboard: { get: async (o) => ({ ...(await fake.dashboard.get(o)), sample: false }) } });
    renderScreen(<DashboardScreen />);
    const fig = await screen.findByRole('img', { name: new RegExp(t('dashboard.chart_dau_title')) }, { timeout: 3000 });
    expect(fig.getAttribute('aria-label')).not.toContain(t('common.sample_tag_sr'));
    expect(document.querySelector('.tag-sample')).toBeNull();
  });
  it('offline: the area error with Retry', async () => {
    devSignInAs('admin');
    setMode('offline');
    renderScreen(<DashboardScreen />);
    expect(await screen.findByRole('button', { name: t('common.retry') })).toBeInTheDocument();
    expect(document.querySelector('.st-err')).toHaveTextContent(t('dashboard.error_offline'));
  });
  it('Recent changes: the ↗ link to All changes in the card head; view-only user.view rows are left out', async () => {
    devSignInAs('admin');
    const fake = createFakeApi();
    const real = await fake.dashboard.get();
    const viewed: AuditRow = { ...real.recent[0], id: 'a_view', action: 'user.view', target: { type: 'user', id: 'u_002' } };
    __setApiForTests({ ...fake, dashboard: { get: async () => ({ ...real, recent: [viewed, ...real.recent] }) } });
    renderScreen(<DashboardScreen />);
    const recent = await screen.findByRole('list', { name: t('dashboard.recent_changes_title') });
    expect(recent).not.toHaveTextContent(actionLabel('user.view'));
    expect(within(recent).getAllByRole('listitem')).toHaveLength(4);
    const open = screen.getByRole('link', { name: t('dashboard.recent_changes_view_all') });
    expect(open).toHaveClass('card-open');
    expect(open.closest('.card-head')).not.toBeNull();
  });
  it('"Updated {time}" beside the title is when this browser read the data', async () => {
    devSignInAs('admin');
    renderScreen(<DashboardScreen />);
    const when = await screen.findByText(/^Updated \d\d:\d\d$/);
    expect(when.tagName).toBe('TIME');
    expect(Math.abs(Date.parse(when.getAttribute('datetime') ?? '') - Date.now())).toBeLessThan(60_000);
    expect(when.closest('.ph-title')).not.toBeNull();
  });
  it('no changes yet: the shared empty state in the card', async () => {
    devSignInAs('admin');
    const fake = createFakeApi();
    __setApiForTests({ ...fake, dashboard: { get: async (o) => ({ ...(await fake.dashboard.get(o)), recent: [] }) } });
    renderScreen(<DashboardScreen />);
    const empty = await screen.findByText(t('dashboard.recent_changes_empty'));
    expect(empty.closest('.card .empty')?.querySelector('.ico-tile svg')).not.toBeNull();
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
    for (const k of ['staff', 'user', 'config', 'content', 'report', 'anatomy'] as const) expect(t(`dashboard.audit_kinds.${k}`)).toBeTruthy();
  });
});
