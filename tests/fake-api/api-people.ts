/* TEST-ONLY fake backend handlers: Sign-in, lookups, dashboard, audit log, users, reports, subscriptions, app config. See server.ts. */
import { CONFIG_TARGETS } from '@/shared/lib/people';
import { can } from '@/shared/lib/rbac';
import { isNumberSetting, uploadLimitsFrom, validateGrievanceContact, validateClientNames, validateMaintenance, validateMinVersion, validateNumberSetting, validateSandboxAccounts } from '@/shared/lib/domain/config';
import type { AdminUser, AuditEntry, GrievanceContact, Report, ReportStatus, StoreProduct, Subscriber, UserRole, UserStatus } from '@/shared/types/data';
import { ApiError } from '@/shared/lib/api/errors';
import type { AdminApi, AdminConfig, AuditRow, Lookups, ReportView, UserActivity } from '@/shared/lib/api/types';
import { checkSignIn } from '@/shared/lib/api/signIn';
import { readSession, subscribeSession, writeSession } from '@/shared/lib/api/sessionStore';
import type { AppConfig, DbShape } from './types';
import { simulateRequest } from './connection';
import { getDb } from './store';
import { clone, conflict, hasErrors, invalid, itemName, listOf, must, read, write, type ListSpec } from './core';
import { ADMIN_DEMO, DEMO_AUTH, SUBSCRIPTION, TODAY, WORKOUT_CATEGORIES } from './data';
import { sessionFor } from './session';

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
  const user = (id: string | null) => (id ? lookup('user').get(id) ?? null : null);
  const item = (type: string, id: string, fallback?: string): string | null => {
    if (type === 'featured') { const f = featured.get(id); return f ? itemName(db, f.slot, f.item_id) : fallback ?? id; }
    if (!(type in byType)) return fallback ?? null;
    return lookup(type === 'media' ? 'exercise' : type).get(id) ?? fallback ?? id;
  };
  // like the server: a change line never names an app user, nor the person who sent a report
  const unnamed = (type: string) => type === 'user' || type === 'report' || type === 'anatomy' || CONFIG_TARGETS.includes(type);
  const auditRow = (e: AuditEntry): AuditRow => {
    const rp = e.target.type === 'report' ? reports.get(e.target.id) : undefined;
    return {
      ...e,
      who_name: user(e.who),
      target_name: unnamed(e.target.type) ? null : item(e.target.type, e.target.id, e.target.name),
      report: rp ? { type: rp.type } : null,
    };
  };
  const reportView = (r: Report): ReportView => {
    const tg = r.target;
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
/** The stored config (admin_demo.json app_config, flat) in the server's AdminConfig shape. */
function adminConfig(c: AppConfig): AdminConfig {
  return {
    values: {
      coach_enabled: c.coach_enabled, form_check_enabled: c.form_check_enabled, maintenance_message: c.maintenance_message,
      min_app_version: c.min_app_version, client_names: c.client_names, limits: c.limits, image_sizes: c.image_sizes,
      plans: c.plans, uploads: c.uploads, coach: c.coach, sandbox_purchase_accounts: c.sandbox_purchase_accounts,
      retention: c.retention, own_items: c.own_items, grievance_contact: c.grievance_contact,
    },
    limits_ranges: c.limits_ranges,
    maintenance_message_max_chars: c.maintenance_message_max_chars,
    maintenance_message_forbidden_pattern: c.maintenance_message_forbidden_pattern,
    client_name_max_chars: c.client_name_max_chars,
    client_name_pattern: c.client_name_pattern,
    min_app_version_pattern: c.min_app_version_pattern,
    sandbox_purchase_accounts_max: c.sandbox_purchase_accounts_max,
  };
}
const USER_ROLES: readonly string[] = ['user', 'admin', 'content_editor', 'support'] satisfies UserRole[];
/** The user page's Recent activity length and the reset email's resend cooldown, as the server's. */
const RECENT_EVENTS = 10;
const RESET_COOLDOWN_MS = 60_000;
const DAYS: readonly number[] = [7, 14, 30];

/* The user page as the server answers it. The seed has no workout log per day, so the fake puts one workout a day on
   the last days of the range (as many as the person logged, at most one per day), 45 minutes each. */
function userActivity(db: DbShape, u: AdminUser, days: number): UserActivity {
  const trained = Math.min(u.workouts_logged, days);
  const points = Array.from({ length: days }, (_, i) => ({ date: daysBeforeToday(days - 1 - i), value: i >= days - trained ? 1 : 0 }));
  const staff = new Map(db.users.filter((x) => x.role !== 'user').map((x) => [x.id, x.display_name]));
  const recent = db.audit
    .filter((e) => e.target.type === 'user' && e.target.id === u.id && e.action !== 'user.view')
    .sort((a, b) => b.when.localeCompare(a.when))
    .slice(0, RECENT_EVENTS)
    .map((e) => {
      const by = e.who == null ? 'system' as const : e.who === u.id ? 'self' as const : 'staff' as const;
      return { action: e.action, when: e.when, by, who_name: by === 'staff' ? staff.get(e.who!) ?? null : null };
    });
  return {
    range: { days: days as UserActivity['range']['days'], start: points[0].date, end: TODAY },
    totals: { workouts: trained, plans_followed: u.workouts_logged > 0 ? 1 : 0, active_days: trained, minutes: trained * 45 },
    points,
    recent,
  };
}

const is = <T,>(get: (r: T) => string) => (r: T, v: string) => get(r) === v;

const daysBeforeToday = (n: number) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
/* The Users `last_active` filter as the server has it (repositories/admin.py last_active_is): "over_30d" counts
   never-active users too; any other value is a 422. */
function lastActiveIs(u: AdminUser, v: string): boolean {
  const seen = u.last_active;
  if (v === 'never') return seen == null;
  if (v === 'over_30d') return seen == null || seen < daysBeforeToday(30);
  if (v === '7d' || v === '30d') return seen != null && seen >= daysBeforeToday(v === '7d' ? 7 : 30);
  throw invalid({ last_active: { key: 'errors.field_invalid' } });
}

/* The lists as the server has them (API.md §19 "Lists"). */
const USERS: ListSpec<AdminUser> = {
  filters: { plan: is((u) => u.plan), status: is((u) => u.status), role: is((u) => u.role), last_active: lastActiveIs },
  // with "@": the exact email; else part of the name
  search: (u, q) => (q.includes('@') ? u.email.toLowerCase() === q : u.display_name.toLowerCase().includes(q)),
  sorts: {
    joined: (u) => u.joined, name: (u) => u.display_name, email: (u) => u.email, plan: (u) => u.plan, status: (u) => u.status,
    role: (u) => u.role, last_active: (u) => u.last_active, workouts: (u) => u.workouts_logged,
  },
  defaultOrder: 'desc',
};
const AUDIT: ListSpec<AuditRow> = { sorts: { when: (e) => e.when, who: (e) => e.who_name, role: (e) => e.role }, defaultOrder: 'desc' };
const REPORT_ORDER: Record<ReportStatus, number> = { open: 0, in_review: 1, resolved: 2 };
const REPORTS: ListSpec<ReportView> = {
  filters: { status: is((r) => r.status), type: is((r) => r.type) },
  sorts: { created: (r) => r.created, type: (r) => r.type, about: (r) => r.about?.name ?? null, status: (r) => REPORT_ORDER[r.status], assigned: (r) => r.assignee_name },
  defaultOrder: 'desc',
};
const SUBSCRIBERS: ListSpec<Subscriber> = {
  sorts: {
    started: (s) => s.started_at, user: (s) => s.display_name, product: (s) => s.product_key, store: (s) => s.store,
    renews: (s) => s.renews_on ?? s.access_until, status: (s) => s.status,
  },
  defaultOrder: 'desc',
};

/** The store products, from the subscription file's plans (no prices: the stores own them). */
// Demo store ids are unknown, so they stay null (the screen says "not set").
const STORE_PRODUCTS: StoreProduct[] = (SUBSCRIPTION.plans.find((p) => p.id === 'premium')?.prices ?? [])
  .map((pr) => ({ key: pr.id, period: pr.period, play_product_id: null, app_store_product_id: null }));

/** Changes against the previous range: made up for the demo (the page carries Sample data); one falls to show a drop. */
const DEMO_CHANGE = { users: 6.8, exercises: -2.5, daily_active_users: 8.9, workouts_per_day: 11.4 } as const;

const CONFIG_KEYS: readonly string[] = ['coach_enabled', 'form_check_enabled', 'maintenance_message', 'min_app_version', 'client_names', 'limits', 'image_sizes', 'plans', 'uploads', 'coach', 'sandbox_purchase_accounts', 'retention', 'own_items', 'grievance_contact'];

export const peopleApi: Pick<AdminApi, 'auth' | 'lookups' | 'dashboard' | 'audit' | 'users' | 'reports' | 'subscriptions' | 'config'> = {
  auth: {
    async signIn(email, password, o) {
      const fields = checkSignIn(email, password);
      if (fields) throw invalid(fields);
      const em = email.trim();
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
    // the fake backend has no sign-in cookie: a tab without a stored session stays signed out
    async restore() {},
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
    uploadLimits: uploadLimitsFrom(ADMIN_DEMO.upload_limits, db.config.uploads),
    people: Object.fromEntries(db.users.map((u) => [u.id, { name: u.display_name, role: u.role }])),
    today: TODAY,
  })),

  dashboard: {
    get: (o) => read('dashboard', o, ({ db, me }) => {
      const days = o?.days ?? 14;
      if (!DAYS.includes(days)) throw invalid({ days: { key: 'common.invalid_choice' } });
      // the demo file holds 14 days; a longer range shows what there is
      const series = ADMIN_DEMO.analytics.series.map((s) => {
        const points = s.points.slice(-days);
        return { id: s.id, total: points.reduce((a, p) => a + p.value, 0), change_pct: DEMO_CHANGE[s.id], points };
      });
      const dates = series[0]?.points.map((p) => p.date) ?? [];
      return {
        sample: true,
        range: { days, start: dates[0] ?? TODAY, end: dates[dates.length - 1] ?? TODAY },
        kpis: [
          { id: 'users' as const, value: db.users.length, change_pct: DEMO_CHANGE.users },
          { id: 'exercises' as const, value: db.exercises.length, change_pct: DEMO_CHANGE.exercises },
          { id: 'programs' as const, value: db.programs.length, change_pct: null },
        ],
        attention: {
          missing_media: db.exercises.filter((e) => db.media[e.id]?.image.status !== 'ready' || db.media[e.id]?.video.status !== 'ready').length,
          drafts: db.exercises.filter((e) => e.status === 'draft').length,
          open_reports: db.reports.filter((r) => r.status !== 'resolved').length,
        },
        series,
        content: {
          exercises: db.exercises.length, programs: db.programs.length, muscle_groups: db.groups.length, foods: db.foods.length,
          media_files: Object.values(db.media).reduce((n, m) => n + (m.image.current ? 1 : 0) + (m.video.current ? 1 : 0), 0),
        },
        system: { database: 'ok' },
        // like the server: the change log is only sent to roles with audit.view
        recent: can(me.role, 'audit', 'view') ? db.audit.slice(-6).reverse().map(names(db).auditRow) : [],
      };
    }),
  },

  // pages first, then names: only the rows sent get looked up
  audit: { list: (o) => read('audit', o, ({ db }) => listOf(db.audit.map(names(db).auditRow), o, AUDIT)) },

  users: {
    list: (o) => read('users', o, ({ db }) => listOf(db.users, o, USERS)),
    summary: (o) => read('users', o, ({ db }) => ({
      total: db.users.length,
      active_7d: db.users.filter((u) => lastActiveIs(u, '7d')).length,
      premium: db.users.filter((u) => u.plan === 'premium').length,
      suspended: db.users.filter((u) => u.status === 'suspended').length,
    })),
    get: (id, o) => read('users', o, ({ db }) => must(db.users.find((u) => u.id === id))),
    activity: (id, o) => read('users', o, ({ db }) => {
      const days = o?.days ?? 14;
      if (!DAYS.includes(days)) throw invalid({ days: { key: 'common.invalid_choice' } });
      return userActivity(db, must(db.users.find((u) => u.id === id)), days);
    }),
    // admin only and never yourself, so an active admin always remains
    setRole: (id, role, o) => write('users', 'edit', o, ({ db, me, audit }) => {
      if (me.role !== 'admin') throw new ApiError('forbidden', { details: { area: 'users', action: 'edit' } });
      if (!USER_ROLES.includes(role)) throw invalid({ role: { key: 'common.invalid_choice' } });
      if (id === me.userId) throw conflict({ key: 'conflict.self' });
      const u = must(db.users.find((x) => x.id === id));
      if (u.role !== role) { u.role = role; audit('user.role', { type: 'user', id: u.id }); }
      return u;
    }),
    sendPasswordReset: (id, o) => write('users', 'edit', o, ({ db, me, audit }) => {
      if (id === me.userId) throw conflict({ key: 'conflict.self' });
      const u = must(db.users.find((x) => x.id === id));
      if (u.role !== 'user' && me.role !== 'admin') throw new ApiError('forbidden', { details: { area: 'users', action: 'edit' } });
      if (u.status !== 'active') throw conflict({ key: 'conflict.suspended' });
      const last = db.audit.findLast((e) => e.action === 'user.password_reset' && e.target.id === u.id);
      if (last && Date.now() - Date.parse(last.when) < RESET_COOLDOWN_MS) {
        throw new ApiError('validation', { message: { key: 'users.reset_rate_limited', count: 1 }, code: 'rate_limited' });
      }
      audit('user.password_reset', { type: 'user', id: u.id });
    }),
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
      audit('user.delete', { type: 'user', id: u.id });
    }),
  },

  reports: {
    list: (o) => read('reports', o, ({ db }) => listOf(db.reports.map(names(db).reportView), o, REPORTS)),
    // the seed keeps no resolve date: every resolved report counts as resolved within the week
    summary: (o) => read('reports', o, ({ db, me }) => ({
      open: db.reports.filter((r) => r.status === 'open').length,
      assigned_to_me: db.reports.filter((r) => r.status !== 'resolved' && r.assigned_to === me.userId).length,
      resolved_7d: db.reports.filter((r) => r.status === 'resolved').length,
    })),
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
    get: (o) => read('subscriptions', o, ({ db }) => ({
      sample: true,
      plans: [{ id: 'premium' as const, products: STORE_PRODUCTS }],
      premiumPrograms: db.programs.filter((p) => p.access === 'premium').map((p) => ({ id: p.id, name: p.name })),
      subscribers: listOf(db.subscribers, o, SUBSCRIBERS),
    })),
  },

  config: {
    get: (o) => read('config', o, ({ db }) => adminConfig(db.config)),
    // Answers like the server (API.md §19): unknown key -> fields.key, bad value -> paths under the key, both with
    // the server's field keys (errors.*).
    set: (key, value, o) => write('config', 'edit', o, ({ db, audit }) => {
      const c = db.config;
      const bad = (path: string) => invalid({ [path]: { key: 'errors.field_invalid' } });
      if (!CONFIG_KEYS.includes(key)) throw bad('key');
      const textKey = key === 'maintenance_message' || key === 'min_app_version';
      if (textKey && typeof value !== 'string') throw bad(key);
      if (key === 'maintenance_message') {
        const e = validateMaintenance(String(value), c.maintenance_message_max_chars, c.maintenance_message_forbidden_pattern);
        if (e) throw invalid({ maintenance_message: e });
        c.maintenance_message = String(value).trim();
      } else if (key === 'min_app_version') {
        const e = validateMinVersion(String(value), c.min_app_version_pattern);
        if (e) throw invalid({ min_app_version: e });
        c.min_app_version = String(value).trim();
      } else if (key === 'client_names') {
        const names = value as AppConfig['client_names'];
        const er = validateClientNames(names, c.client_name_max_chars, c.client_name_pattern);
        if (hasErrors(er)) throw invalid(er);
        c.client_names = { mobile: names.mobile.trim(), admin: names.admin.trim() };
      } else if (key === 'sandbox_purchase_accounts') {
        const er = validateSandboxAccounts(value, c.sandbox_purchase_accounts_max);
        if (hasErrors(er)) throw invalid(er);
        c.sandbox_purchase_accounts = [...(value as string[])];
      } else if (key === 'grievance_contact') {
        const er = validateGrievanceContact(value, c.maintenance_message_forbidden_pattern);
        if (hasErrors(er)) throw invalid(er);
        const v = value as GrievanceContact;
        c.grievance_contact = { officer_name: v.officer_name.trim(), email: v.email.trim().toLowerCase(), privacy_notice_version: v.privacy_notice_version, breach_contact_email: v.breach_contact_email.trim().toLowerCase() };
      } else if (isNumberSetting(key)) {
        const er = validateNumberSetting(key, value, c.limits_ranges);
        if (hasErrors(er)) throw invalid(er);
        (c as unknown as Record<string, unknown>)[key] = structuredClone(value);
      } else {
        if (typeof value !== 'boolean') throw bad(key);
        c[key as 'coach_enabled' | 'form_check_enabled'] = value;
      }
      // the server's names (services/meta.py): action config.set on target type configuration
      audit('config.set', { type: 'configuration', id: key });
      return adminConfig(c);
    }),
  },
};
