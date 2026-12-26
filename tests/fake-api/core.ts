/* TEST-ONLY fake backend plumbing shared by the handlers: request wrappers (network -> auth -> RBAC -> change -> audit ->
   persist), error helpers, display names, and what the server stores (clean*). */
import { can } from '@/shared/lib/rbac';
import { estMinutes, type ExerciseInput, type FieldErrors, type FoodInput, type ProgramInput } from '@/shared/lib/domain/content';
import type { Session } from '@/shared/types/admin';
import type { Action, Area, AuditTarget, FeaturedItem, Id, StaffRole } from '@/shared/types/data';
import { ApiError, type Msg } from '@/shared/lib/api/errors';
import type { FeaturedRow, ListQuery, MediaRow, Page, RequestOptions, SortOrder } from '@/shared/lib/api/types';
import type { DbShape, StoredProgram } from './types';
import { simulateRequest } from './connection';
import { ADMIN_DEMO, nowIst } from './data';
import { commit, getDb } from './store';
import { newId } from './rules';
import { pendingMedia } from './seed';
import { caller } from './session';

export const clone = <T,>(o: T): T => (o === undefined ? o : (JSON.parse(JSON.stringify(o)) as T));

// ---- request plumbing -----------------------------------------------------------------------------------------------
export interface Ctx { db: DbShape; me: Session; audit: (action: string, target: AuditTarget) => void }

/** A read: network, then auth + RBAC view. */
export async function read<T>(area: Area | null, o: RequestOptions | undefined, fn: (c: Ctx) => T): Promise<T> {
  await simulateRequest(o?.signal);
  const db = getDb();
  const me = caller(db);
  if (area) guard(me.role, area, 'view');
  return clone(fn({ db, me, audit: () => undefined }));
}

/** A write: network, then auth + RBAC for this action, then the change, the audit entry and persistence. */
export async function write<T>(area: Area, action: Action, o: RequestOptions | undefined, fn: (c: Ctx) => T): Promise<T> {
  await simulateRequest(o?.signal);
  const db = getDb();
  const me = caller(db);
  guard(me.role, area, action);
  const audit = (a: string, target: AuditTarget) => {
    db.seq += 1;
    db.audit.push({ id: `a_new_${db.seq}`, who: me.userId, role: me.role, action: a, target, when: nowIst() });
  };
  const out = fn({ db, me, audit });
  commit();
  return clone(out);
}

export function guard(role: StaffRole, area: Area, action: Action) {
  if (!can(role, area, action)) throw new ApiError('forbidden', { details: { area, action } });
}

export const notFound = () => new ApiError('not_found');
export const invalid = (fields: FieldErrors) => new ApiError('validation', { fields });
export const conflict = (message: Msg, details?: Record<string, unknown>) => new ApiError('conflict', { message, details });
export function must<T>(v: T | undefined | null): T {
  if (v == null) throw notFound();
  return v;
}
export const hasErrors = (e: FieldErrors) => Object.keys(e).length > 0;

/** How the server lists one resource (API.md §19 "Lists"): its filters, search and sort keys. */
export interface ListSpec<T> {
  filters?: Record<string, (row: T, value: string) => boolean>;
  /** Whether a row matches the trimmed, lower-case search. */
  search?: (row: T, q: string) => boolean;
  sorts?: Record<string, (row: T) => string | number | null>;
  defaultOrder?: SortOrder;
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const fieldInvalid = (field: string) => invalid({ [field]: { key: 'errors.field_invalid' } });

function compare(a: string | number | null, b: string | number | null): number {
  if (a == null || b == null) return a == null ? (b == null ? 0 : -1) : 1; // none first, like the server
  return typeof a === 'number' && typeof b === 'number' ? a - b : collator.compare(String(a), String(b));
}

/** One page of a list, like the server: filters, q, sort and order, then a cursor that is only good for that exact
    query (else 422 on `cursor`); unknown sort / order / filter is 422 on that field. `total` counts every match. */
export function listOf<T>(rows: T[], o: ListQuery<unknown, string> = {}, spec: ListSpec<T> = {}): Page<T> {
  const sortKeys = Object.keys(spec.sorts ?? {});
  const sort = o.sort ?? sortKeys[0];
  const order = o.order ?? spec.defaultOrder ?? 'asc';
  if (o.sort != null && !sortKeys.includes(o.sort)) throw fieldInvalid('sort');
  if (order !== 'asc' && order !== 'desc') throw fieldInvalid('order');
  const limit = o.limit ?? 25;
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw fieldInvalid('limit');

  const filters = Object.entries((o.filters ?? {}) as Record<string, string | undefined>).filter(([, v]) => v);
  for (const [k] of filters) if (!spec.filters?.[k]) throw fieldInvalid(k);
  const q = o.q?.trim().toLowerCase() ?? '';
  let out = rows.filter((r) => filters.every(([k, v]) => spec.filters![k](r, v!)) && (!q || !spec.search || spec.search(r, q)));
  const key = sort ? spec.sorts![sort] : null;
  if (key) {
    const dir = order === 'asc' ? 1 : -1;
    out = out.map((r) => [key(r), r] as const).sort((a, b) => dir * compare(a[0], b[0])).map((x) => x[1]);
  }

  const query = JSON.stringify({ filters, q, sort, order });
  let start = 0;
  // offset lists also open page N directly; page and cursor together are refused on `page`
  if (o.page != null) {
    if (o.cursor || !Number.isInteger(o.page) || o.page < 1 || o.page > 10_000) throw fieldInvalid('page');
    start = (o.page - 1) * limit;
  } else if (o.cursor) {
    const at = o.cursor.indexOf(':');
    start = Number(o.cursor.slice(0, at));
    if (at < 1 || o.cursor.slice(at + 1) !== query || !Number.isInteger(start)) throw fieldInvalid('cursor');
  }
  const end = start + limit;
  return { items: out.slice(start, end), next_cursor: end < out.length ? `${end}:${query}` : null, total: out.length };
}

const r1 = (n: number) => Math.round(n * 10) / 10;

// ---- display names the server puts in messages -------------------------------------------------------------------
export function itemName(db: DbShape, slot: FeaturedItem['slot'], id: Id): string {
  if (slot === 'home_program') return db.programs.find((p) => p.id === id)?.name ?? id;
  if (slot === 'explore_exercise') return db.exercises.find((e) => e.id === id)?.name ?? id;
  return db.foods.find((f) => f.id === id)?.display_name ?? id;
}

export function mediaRow(db: DbShape, id: Id): MediaRow {
  const e = must(db.exercises.find((x) => x.id === id));
  return { exercise_id: e.id, name: e.name, exercise_status: e.status, media: db.media[e.id] ?? pendingMedia() };
}

export const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((res, rej) => {
  const h = setTimeout(res, ms);
  signal?.addEventListener('abort', () => { clearTimeout(h); rej(new ApiError('cancelled')); }, { once: true });
});

// ---- cleaning (what the server stores) --------------------------------------------------------------------------------
export function cleanExercise(d: ExerciseInput, full: boolean) {
  const trimList = (a: string[]) => a.map((s) => s.trim()).filter(Boolean);
  return {
    ...d,
    name: d.name.trim(),
    // a draft has them too (validateExercise); the cast keeps the stored type
    difficulty: d.difficulty as DbShape['exercises'][number]['difficulty'],
    exercise_type: d.exercise_type as DbShape['exercises'][number]['exercise_type'],
    description: d.description.trim(),
    starting_position: d.starting_position.trim(),
    breathing: d.breathing.trim(),
    movement_steps: full ? d.movement_steps.map((s) => s.trim()) : trimList(d.movement_steps),
    common_mistakes: trimList(d.common_mistakes),
    safety: trimList(d.safety),
    unlisted_equipment: d.unlisted_equipment.trim() || null,
  } as Omit<DbShape['exercises'][number], 'id' | 'status' | 'updated' | 'updated_by' | 'thumbnail' | 'media' | 'media_status'>;
}

/** Routine ids are global and never reused (API.md §19): a new routine (id null) gets the next free
    `{programId}_r{n}`; schedule days naming a new routine by routine_index get its id. `taken` = every id ever used. */
export function cleanProgram(d: ProgramInput, programId: Id, taken: Set<Id>): Omit<StoredProgram, 'id' | 'status'> {
  let n = 1;
  const nextId = () => {
    while (taken.has(`${programId}_r${n}`)) n++;
    const id = `${programId}_r${n}`;
    taken.add(id);
    return id;
  };
  const routines = d.routines.map((rt) => ({
    id: rt.id ?? nextId(), name: rt.name.trim(), focus: rt.focus, exercises: rt.exercises, estimated_minutes: estMinutes(rt),
  }));
  return {
    name: d.name.trim(), category_id: d.category_id, access: d.access, description: d.description,
    level: d.level as StoredProgram['level'],
    weeks: d.weeks === '' || d.weeks == null ? null : Number(d.weeks),
    days_per_week: Number(d.days_per_week),
    schedule: d.schedule.map((s) => ({ day: s.day, routine_id: s.routine_index != null ? routines[s.routine_index]?.id ?? null : s.routine_id ?? null })),
    routines,
  };
}

const META_MAX = 400;
const metaText = (v: unknown) => (typeof v === 'string' && v.trim() && v.length <= META_MAX ? v.trim() : undefined);
/** A serving's optional provenance (approx, basis, flag), kept only when well-formed (untrusted input). */
function portionMeta(p: FoodInput['portions'][number]): { approx?: boolean; basis?: string; flag?: string } {
  const out: { approx?: boolean; basis?: string; flag?: string } = {};
  if (typeof p.approx === 'boolean') out.approx = p.approx;
  const basis = metaText(p.basis);
  if (basis) out.basis = basis;
  const flag = metaText(p.flag);
  if (flag) out.flag = flag;
  return out;
}

export function cleanFood(d: FoodInput) {
  return {
    display_name: d.display_name.trim(),
    category: d.category,
    state: d.state.trim(),
    per_100g: { kcal: r1(Number(d.kcal)), protein_g: r1(Number(d.protein_g)), carbs_g: r1(Number(d.carbs_g)), fat_g: r1(Number(d.fat_g)) },
    portions: d.portions.map((p) => ({
      id: p.id || newId(String(p.label), () => false, 'portion'), label: String(p.label).trim(), grams: Number(p.grams), ...portionMeta(p),
    })),
    diet_tags: [...d.diet_tags],
    source: d.source.trim(),
    estimate: true,
  };
}

export function checkFeatured(db: DbShape, d: Omit<FeaturedItem, 'id'>, selfId?: Id) {
  const er: FieldErrors = {};
  const slot = ADMIN_DEMO.featured.slots.find((s) => s.id === d.slot);
  if (!slot) er.slot = { key: 'featured.validation.slot_required' };
  if (!d.item_id) er.item = { key: 'featured.validation.item_required' };
  else if (slot) {
    const src = slot.source === 'programs' ? db.programs : slot.source === 'exercises' ? db.exercises : db.foods;
    const it = (src as { id: Id; status?: string }[]).find((x) => x.id === d.item_id);
    if (!it) er.item = { key: 'featured.validation.item_required' };
    else if (it.status === 'draft') er.item = { key: 'featured.validation.item_draft', params: { name: itemName(db, d.slot, d.item_id) } };
  }
  if (!d.start) er.start = { key: 'featured.validation.start_required' };
  if (!d.end) er.end = { key: 'featured.validation.end_required' };
  else if (d.start && d.end < d.start) er.end = { key: 'featured.validation.end_before_start' };
  if (hasErrors(er)) throw invalid(er);
  // like the server: taken dates are a 409 `overlap` with the clashing entry (and its name), not a field error
  const clash = featuredClash(db.featured, d.slot, d.start, d.end, selfId);
  if (clash) {
    const featured = featuredRow(db, clash);
    throw conflict({ key: 'featured.validation.overlap', params: { slot: clash.slot, name: featured.item_name, start: clash.start, end: clash.end } }, { reason: 'overlap', clash: clash.id, featured });
  }
}

/** Another entry in the same slot whose dates overlap (dates are inclusive), as the server checks. */
export const featuredClash = (all: FeaturedItem[], slot: FeaturedItem['slot'], start: string, end: string, exceptId?: Id) =>
  all.find((o) => o.slot === slot && o.id !== exceptId && start <= o.end && o.start <= end);

/** A featured entry as the server lists it: with its item's name. */
export const featuredRow = (db: DbShape, f: FeaturedItem): FeaturedRow => ({ ...f, item_name: itemName(db, f.slot, f.item_id) });

/** Exposed for the dev toolbar and tests. */
