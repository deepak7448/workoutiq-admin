/* Demo server handlers: Sign-in, lookups, dashboard, audit log, users, reports, subscriptions, app config. See server.ts. */
import { ADMIN_DEMO, DEMO_AUTH, SUBSCRIPTION, WORKOUT_CATEGORIES } from '@/shared/data';
import { TODAY } from '@/shared/lib/format';
import { validateMaintenance, validateMinVersion, type FieldErrors } from '@/shared/lib/domain/content';
import type { DbShape } from '@/shared/types/admin';
import type { AuditEntry, Report, ReportStatus, UserStatus } from '@/shared/types/data';
import { ApiError } from '../errors';
import { simulateRequest } from '../connection';
import type { AdminApi, AuditRow, Lookups, ReportView } from '../types';
import { getDb } from './store';
import { EMAIL_RX, clone, conflict, hasErrors, invalid, itemName, must, read, write } from './core';
import { readSession, sessionFor, subscribeSession, writeSession } from './session';

/* Display names the server adds to audit lines and reports (one index per call, no lookups per row). */
function names(db: DbShape) {
  const index = <T extends { id: string }>(rows: T[], name: (r: T) => string) => new Map(rows.map((r) => [r.id, name(r)]));
  const featured = new Map(db.featured.map((f) => [f.id, f]));
  const byType: Record<string, () => Map<string, string>> = {
    user: () => index(db.users, (u) => u.display_name),
    exercise: () => index(db.exercises, (e) => e.name),
    food: () => index(db.foods, (f) => f.display_name),
    program: () => index(db.programs, (x) => x.name),
    muscle: () => index(db.muscles, (m) => m.display_name),
    muscle_group: () => index(db.groups, (g) => g.display_name),
  };
  const built = new Map<string, Map<string, string>>();
  const lookup = (type: string) => {
    let m = built.get(type);
    if (!m) { m = byType[type](); built.set(type, m); }
    return m;
  };
  const reports = new Map(db.reports.map((r) => [r.id, r]));
  const user = (id: string) => lookup('user').get(id) ?? id;
  const item = (type: string, id: string, fallback?: string): string | null => {
    if (type === 'featured') { const f = featured.get(id); return f ? itemName(db, f.slot, f.item_id) : fallback ?? id; }
    if (!(type in byType)) return fallback ?? null;
    return lookup(type === 'media' ? 'exercise' : type).get(id) ?? fallback ?? id;
  };
  const auditRow = (e: AuditEntry): AuditRow => {
    const rp = e.target.type === 'report' ? reports.get(e.target.id) : undefined;
    return {
      ...e,
      who_name: user(e.who),
      target_name: e.target.type === 'report' || e.target.type === 'config' || e.target.type === 'anatomy' ? null : item(e.target.type, e.target.id, e.target.name),
      ...(rp ? { report: { type: rp.type, reporter_name: user(rp.reporter_id) } } : {}),
    };
  };
  const reportView = (r: Report): ReportView => {
    const tg = (r.target as Report['target'] | null) ?? null;
    return {
      ...r,
      about: tg ? { type: tg.type, id: tg.id, name: item(tg.type, tg.id) ?? tg.id } : null,
      reporter_name: user(r.reporter_id),
      assignee_name: r.assigned_to ? user(r.assigned_to) : null,
    };
  };
  return { auditRow, reportView };
}

/* Untrusted input: the client's enums and setting keys are checked like the FastAPI schemas will. */
const USER_STATUSES: readonly string[] = ['active', 'suspended'] satisfies UserStatus[];
const REPORT_STATUSES: readonly string[] = ['open', 'in_review', 'resolved'] satisfies ReportStatus[];
const CONFIG_KEYS: readonly string[] = ['coach_enabled', 'form_check_enabled', 'maintenance_message', 'min_app_version'];

export const peopleApi: Pick<AdminApi, 'auth' | 'lookups' | 'dashboard' | 'audit' | 'users' | 'reports' | 'subscriptions' | 'config'> = {
  auth: {
    async signIn(email, password, o) {
      const fields: FieldErrors = {};
      const em = email.trim();
      if (!em) fields.email = { key: 'sign_in.error_email_required' };
      else if (!EMAIL_RX.test(em)) fields.email = { key: 'sign_in.error_email_format' };
      if (!password) fields.password = { key: 'sign_in.error_password_required' };
      if (hasErrors(fields)) throw invalid(fields);
      await simulateRequest(o?.signal);
      const db = getDb();
      const u = db.users.find((x) => x.email.toLowerCase() === em.toLowerCase());
      const okPw = password === DEMO_AUTH.demo_password;
      const staff = u && ADMIN_DEMO.admin_staff.accounts.find((a) => a.user_id === u.id);
      if (u && okPw && staff && u.status === 'suspended') throw new ApiError('validation', { message: { key: 'sign_in.error_suspended' } });
      if (u && okPw && staff) { const s = sessionFor(u.id); writeSession(s); return clone(s); }
      throw new ApiError('validation', { message: { key: u && okPw && !staff ? 'sign_in.not_staff' : 'sign_in.error_wrong' } });
    },
    async signOut() { writeSession(null); },
    verify: (o) => read(null, o, ({ me }) => me),
    session: () => readSession(),
    subscribe: (l) => subscribeSession(l),
  },

  lookups: (o) => read(null, o, ({ db }): Lookups => ({
    equipment: db.equipment,
    groups: [...db.groups].sort((a, b) => a.order - b.order),
    workoutCategories: WORKOUT_CATEGORIES,
    exerciseCategories: [...new Set(db.exercises.map((e) => e.category))],
    foodCategories: [...new Set(db.foods.map((f) => f.category))],
    dietTags: ['veg', 'vegan', 'egg', 'non_veg'],
    featuredSlots: ADMIN_DEMO.featured.slots,
    uploadLimits: ADMIN_DEMO.upload_limits,
    people: Object.fromEntries(db.users.map((u) => [u.id, { name: u.display_name, role: u.role }])),
    today: TODAY,
  })),

  dashboard: {
    get: (o) => read('dashboard', o, ({ db }) => {
      const wk = ADMIN_DEMO.analytics.week;
      const workouts = ADMIN_DEMO.analytics.series.find((s) => s.id === 'workouts_per_day')?.points ?? [];
      return {
        sample: true as const,
        week: wk,
        kpis: [
          { id: 'users' as const, value: db.users.length, week: false },
          { id: 'active_this_week' as const, value: db.users.filter((u) => u.last_active >= wk.start).length, week: true },
          { id: 'premium' as const, value: db.users.filter((u) => u.plan === 'premium').length, week: false },
          { id: 'workouts_this_week' as const, value: workouts.filter((p) => p.date >= wk.start).reduce((a, p) => a + p.value, 0), week: true },
        ],
        series: ADMIN_DEMO.analytics.series,
        recent: db.audit.slice(-6).reverse().map(names(db).auditRow),
      };
    }),
  },

  audit: { list: (o) => read('dashboard', o, ({ db }) => { const n = names(db); return db.audit.slice().reverse().map(n.auditRow); }) },

  users: {
    list: (o) => read('users', o, ({ db }) => db.users),
    get: (id, o) => read('users', o, ({ db }) => must(db.users.find((u) => u.id === id))),
    setStatus: (id, status, o) => write('users', 'edit', o, ({ db, me, audit }) => {
      if (!USER_STATUSES.includes(status)) throw invalid({ status: { key: 'common.invalid_choice' } });
      const u = must(db.users.find((x) => x.id === id));
      if (u.id === me.userId) throw conflict({ key: 'users.staff_self_note' });
      // staff accounts: only an admin may suspend or restore them, and the last active admin is never suspended
      if (u.role !== 'user' && me.role !== 'admin') throw new ApiError('forbidden', { message: { key: 'users.staff_admin_only' } });
      if (u.role === 'admin' && status === 'suspended' && !db.users.some((x) => x.id !== u.id && x.role === 'admin' && x.status === 'active')) {
        throw conflict({ key: 'users.last_admin' });
      }
      if (u.status !== status) { u.status = status; audit(status === 'suspended' ? 'user.suspend' : 'user.restore', { type: 'user', id: u.id }); }
      return u;
    }),
    delete: (id, typedEmail, o) => write('users', 'delete', o, ({ db, me, audit }) => {
      const u = must(db.users.find((x) => x.id === id));
      if (u.id === me.userId) throw conflict({ key: 'users.staff_cant_delete_self' });
      if (u.role !== 'user') throw conflict({ key: 'users.staff_cant_delete' }); // staff (incl. the last admin): never
      if (typedEmail.trim() !== u.email) throw invalid({ email: { key: 'users.delete_type_mismatch', params: { email: u.email } } });
      db.users = db.users.filter((x) => x.id !== u.id);
      db.subscribers = db.subscribers.filter((s) => s.user_id !== u.id);
      audit('user.delete', { type: 'user', id: u.id, name: u.display_name });
    }),
  },

  reports: {
    list: (o) => read('reports', o, ({ db }) => { const n = names(db); return db.reports.map(n.reportView); }),
    get: (id, o) => read('reports', o, ({ db }) => names(db).reportView(must(db.reports.find((r) => r.id === id)))),
    setStatus: (id, status, note, o) => write('reports', 'edit', o, ({ db, me, audit }) => {
      if (!REPORT_STATUSES.includes(status)) throw invalid({ status: { key: 'common.invalid_choice' } });
      if (typeof note !== 'string') throw invalid({ note: { key: 'common.invalid_choice' } });
      const r = must(db.reports.find((x) => x.id === id));
      const n = note.trim();
      if (status === 'resolved' && !n && !r.note) throw invalid({ note: { key: 'reports.resolve_note_required' } });
      r.status = status;
      r.note = n || r.note;
      if (status === 'in_review' && !r.assigned_to) r.assigned_to = me.userId;
      audit(status === 'resolved' ? 'report.resolve' : 'report.status', { type: 'report', id });
      return names(db).reportView(r);
    }),
    saveNote: (id, note, o) => write('reports', 'edit', o, ({ db }) => {
      const r = must(db.reports.find((x) => x.id === id));
      r.note = note.trim() || null;
      return names(db).reportView(r);
    }),
  },

  subscriptions: {
    get: (o) => read('subscriptions', o, ({ db }) => {
      const users = new Map(db.users.map((u) => [u.id, u.display_name]));
      return {
        sample: true as const,
        plans: SUBSCRIPTION.plans,
        premiumPrograms: db.programs.filter((p) => p.access === 'premium').map((p) => ({ id: p.id, name: p.name })),
        subscribers: db.subscribers.map((s) => ({ ...s, display_name: users.get(s.user_id) ?? s.user_id })),
      };
    }),
  },

  config: {
    get: (o) => read('config', o, ({ db }) => db.config),
    set: (key, value, o) => write('config', 'edit', o, ({ db, audit }) => {
      const c = db.config;
      if (!CONFIG_KEYS.includes(key)) throw invalid({ key: { key: 'common.invalid_choice' } });
      const textKey = key === 'maintenance_message' || key === 'min_app_version';
      if (textKey && typeof value !== 'string') throw invalid({ [key]: { key: 'common.invalid_choice' } });
      if (key === 'maintenance_message') {
        const e = validateMaintenance(String(value), c.maintenance_message_max_chars);
        if (e) throw invalid({ maintenance_message: e });
        c.maintenance_message = String(value).trim();
      } else if (key === 'min_app_version') {
        const e = validateMinVersion(String(value), c.min_app_version_pattern);
        if (e) throw invalid({ min_app_version: e });
        c.min_app_version = String(value).trim();
      } else {
        if (typeof value !== 'boolean') throw invalid({ [key]: { key: 'common.invalid_choice' } });
        c[key as 'coach_enabled' | 'form_check_enabled'] = value;
      }
      audit('config.edit', { type: 'config', id: key });
      return c;
    }),
  },
};
