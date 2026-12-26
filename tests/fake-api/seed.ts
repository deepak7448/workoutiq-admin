/* TEST-ONLY. The fake store's starting state, built from the canonical seed data (never forked), in the server's shapes.
   Content counts as published (admin_demo.json conventions.exercise_status); every media slot starts "Media pending". */
import type { ExerciseMedia } from '@/shared/types/admin';
import type { AdminUser, Subscriber } from '@/shared/types/data';
import {
  ADMIN_DEMO, DEMO_CUSTOM_ROUTINES, EQUIPMENT, EXERCISES, EXERCISE_MUSCLES, FOODS, MUSCLES, MUSCLE_GROUPS, PROGRAMS, TODAY,
} from './data';
import type { DbShape, DemoSubscriber, DemoUser } from './types';

const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o)) as T;

export const pendingMedia = (): ExerciseMedia => ({
  image: { status: 'pending', current: null, history: [] },
  video: { status: 'pending', current: null, history: [] },
});

/** A person as the server sends them (no country, no demo flag). */
const toUser = (u: DemoUser): AdminUser =>
  ({ id: u.id, display_name: u.display_name, email: u.email, plan: u.plan, status: u.status, joined: u.joined, last_active: u.last_active, workouts_logged: u.workouts_logged, role: u.role });

/** A store subscription as the server reports it: no prices; product key from the billing period. */
const toSubscriber = (s: DemoSubscriber, name: string): Subscriber => ({
  user_id: s.user_id, display_name: name, store: s.store, product_key: s.price_id, status: s.status, sandbox: false,
  started_at: `${s.started_on}T00:00:00+05:30`, renews_on: s.renews_on, access_until: s.access_until,
});

/** A cheap fingerprint of the canonical data, so a `npm run sync` with new data resets stored demo state. */
function fingerprint(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

let seedId: string | null = null;
export function seedVersion(): string {
  seedId ??= fingerprint(JSON.stringify([ADMIN_DEMO, EXERCISES.length, EXERCISE_MUSCLES.length, MUSCLES, MUSCLE_GROUPS, PROGRAMS.programs.length, FOODS.foods.length]));
  return seedId;
}

export function freshDb(): DbShape {
  const exercises = clone(EXERCISES).map((e) => ({ ...e, media: pendingMedia(), status: 'published' as const, updated: null, updated_by: null }));
  return {
    seed: seedVersion(),
    exercises,
    exm: clone(EXERCISE_MUSCLES),
    // the seed has no change times: every muscle was last changed on the demo's day
    muscles: clone(MUSCLES).map((m) => ({ ...m, updated_at: `${TODAY}T00:00:00+05:30` })),
    groups: clone(MUSCLE_GROUPS),
    equipment: clone(EQUIPMENT),
    programs: clone(PROGRAMS.programs).map((p) => ({ ...p, status: 'published' as const })),
    custom: clone(DEMO_CUSTOM_ROUTINES),
    foods: clone(FOODS.foods),
    users: ADMIN_DEMO.users.map(toUser),
    reports: clone(ADMIN_DEMO.reports.items),
    subscribers: ADMIN_DEMO.subscribers.rows.map((r) => toSubscriber(r, ADMIN_DEMO.users.find((u) => u.id === r.user_id)?.display_name ?? r.user_id)),
    audit: clone(ADMIN_DEMO.audit_log.entries),
    featured: clone(ADMIN_DEMO.featured.items),
    config: clone(ADMIN_DEMO.app_config),
    media: Object.fromEntries(exercises.map((e) => [e.id, pendingMedia()])),
    videoChecks: [],
    notificationsSeen: {},
    seq: 0,
  };
}
