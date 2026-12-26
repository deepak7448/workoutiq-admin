/* TEST-ONLY fake backend handlers: the top bar's search and notifications (API.md §19 "Top bar"). See server.ts.
   Notifications are read from the reports (report_new, for roles that view reports) and from the caller's own video
   checks (db.videoChecks, filled by the media fake and by tests), the last 30 days, newest first. `unread`: newer
   than the caller's last "seen". */
import { can } from '@/shared/lib/rbac';
import type { AdminApi, AdminNotification, SearchHit } from '@/shared/lib/api/types';
import type { Area } from '@/shared/types/data';
import { human } from '@/shared/lib/format';
import { invalid, listOf, read, type Ctx } from './core';
import { TODAY, nowIst } from './data';

const PER_TYPE = 5;
const DAYS_KEPT = 30;

const matches = (text: string, q: string) => text.toLowerCase().includes(q);

function hits(c: Ctx, q: string): SearchHit[] {
  const { db, me } = c;
  const top = (area: Area, rows: SearchHit[]) => (can(me.role, area, 'view') ? rows.sort((a, b) => a.title.localeCompare(b.title)).slice(0, PER_TYPE) : []);
  const users = q.includes('@') ? db.users.filter((u) => u.email.toLowerCase() === q) : db.users.filter((u) => matches(u.display_name, q));
  return [
    ...top('users', users.map((u) => ({ type: 'user', id: u.id, title: u.display_name, subtitle: u.email }))),
    ...top('exercises', db.exercises.filter((e) => matches(e.name, q)).map((e) => ({ type: 'exercise', id: e.id, title: e.name, subtitle: human(e.category) }))),
    ...top('programs', db.programs.filter((p) => matches(p.name, q)).map((p) => ({ type: 'program', id: p.id, title: p.name, subtitle: p.category_id }))),
    ...top('nutrition', db.foods.filter((f) => matches(f.display_name, q)).map((f) => ({ type: 'food', id: f.id, title: f.display_name, subtitle: human(f.category) }))),
    ...top('muscles', db.muscles.filter((m) => matches(`${m.display_name} ${m.common_name}`, q)).map((m) => ({ type: 'muscle', id: m.id, title: m.display_name, subtitle: m.common_name }))),
  ];
}

function notifications({ db, me }: Ctx): AdminNotification[] {
  const since = new Date(Date.parse(`${TODAY}T00:00:00Z`) - DAYS_KEPT * 86_400_000).toISOString();
  const seen = db.notificationsSeen[me.userId] ?? '';
  const unread = (at: string) => Date.parse(at) > (seen ? Date.parse(seen) : 0);
  const reports = can(me.role, 'reports', 'view')
    ? db.reports.map((r): AdminNotification => ({ id: r.id, kind: 'report_new', at: r.created, unread: unread(r.created), target_id: r.id, name: null, detail: r.type }))
    : [];
  const videos = db.videoChecks.filter((v) => v.by === me.userId).map((v): AdminNotification => ({
    id: v.id, kind: v.reason ? 'video_rejected' : 'video_ready', at: v.at, unread: unread(v.at), target_id: v.exercise_id,
    name: db.exercises.find((e) => e.id === v.exercise_id)?.name ?? null, detail: v.reason,
  }));
  return [...reports, ...videos].filter((n) => Date.parse(n.at) >= Date.parse(since)).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

export const topBarApi: Pick<AdminApi, 'search' | 'notifications'> = {
  search: (q, o) => read('dashboard', o, (c) => {
    const text = typeof q === 'string' ? q.trim() : '';
    if (text.length < 2 || text.length > 80 || text.includes('\0')) throw invalid({ q: { key: 'errors.field_invalid' } });
    return hits(c, text.toLowerCase());
  }),
  notifications: {
    list: (o = {}) => read('dashboard', o, (c) => {
      const all = notifications(c);
      return { ...listOf(all, { cursor: o.cursor, limit: o.limit }), unread: all.filter((n) => n.unread).length };
    }),
    seen: (o) => read('dashboard', o, ({ db, me }) => {
      db.notificationsSeen[me.userId] = nowIst();
    }),
  },
};
