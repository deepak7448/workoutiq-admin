/* TEST-ONLY fake backend handlers: Exercises, muscles & groups, exercise mapping, workout plans, foods, featured content. See server.ts. */
import { fieldPath } from '@/shared/lib/fieldPaths';
import { exerciseToInput, featuredUse, validateExercise, validateFood, validateMapping, validateMuscle, validateProgram, type FieldErrors, type ProgramInput } from '@/shared/lib/domain/content';
import type { AdminExercise, AdminProgram, Muscle } from '@/shared/types/admin';
import type { FeaturedItem, Food, MuscleGroup } from '@/shared/types/data';
import { ApiError } from '@/shared/lib/api/errors';
import { BULK_MAX_IDS, type AdminApi, type MuscleSummary } from '@/shared/lib/api/types';
import { MUSCLE_GROUPS, TODAY, nowIst } from './data';
import { exerciseUsage, mappingOf, newId } from './rules';
import type { DbShape, StoredProgram } from './types';
import { pendingMedia } from './seed';
import { ALL_COLUMNS, MAX_ROWS, exerciseToolsApi, exportRecord, toCsv } from './api-exercise-tools';
import { simulateRequest } from './connection';
import { getDb } from './store';
import { caller } from './session';
import { checkFeatured, cleanExercise, guard, featuredClash, featuredRow, cleanFood, cleanProgram, conflict, hasErrors, invalid, itemName, listOf, must, read, write, type ListSpec } from './core';

/* The spec §6 groups the app ships with: renamable, never deletable. Groups made in the admin are "custom". Each
   group says how many muscles it holds, as the server does. */
const SEED_GROUP_IDS = new Set(MUSCLE_GROUPS.map((g) => g.id));
const groupView = (db: DbShape, g: MuscleGroup) => ({ ...g, custom: !SEED_GROUP_IDS.has(g.id), muscles: db.muscles.filter((m) => m.group === g.id).length });

/** Like the server: a new group's name is also its group word (40 characters), a rename may be 60. */
function checkGroupName(groups: MuscleGroup[], name: string, selfId: string | null): string {
  const n = typeof name === 'string' ? name.trim() : '';
  const max = selfId ? 60 : 40;
  if (!n) throw invalid({ name: { key: 'muscles.group_validation_name_required' } });
  if (n.length > max) throw invalid({ name: { key: 'errors.too_long', params: { max } } });
  if (groups.some((g) => g.id !== selfId && g.display_name.toLowerCase() === n.toLowerCase())) throw invalid({ name: { key: 'muscles.group_validation_name_taken', params: { name: n } } });
  return n;
}

/** Routine rows whose exercise isn't in the exercise list (untrusted input: ids from the client). */
function unknownExercises(db: DbShape, routines: ProgramInput['routines']): FieldErrors {
  const known = new Set(db.exercises.map((e) => e.id));
  const er: FieldErrors = {};
  routines.forEach((r, ri) => r.exercises.forEach((e, ei) => {
    if (!known.has(e.exercise_id)) er[fieldPath('routines', ri, 'exercises', ei, 'exercise_id')] = { key: 'programs.validation.unknown_exercise' };
  }));
  return er;
}

const is = <T,>(get: (r: T) => string) => (r: T, v: string) => get(r) === v;
const nameHas = <T,>(get: (r: T) => string) => (r: T, q: string) => get(r).toLowerCase().includes(q);
const LEVEL_ORDER: Record<string, number> = { beginner: 0, intermediate: 1, advanced: 2 };

/* The lists as the server has them (API.md §19 "Lists"). */
export const exerciseList = (db: DbShape): ListSpec<AdminExercise> => ({
  filters: {
    category: is((e) => e.category), difficulty: is((e) => e.difficulty), type: is((e) => e.exercise_type), status: is((e) => e.status),
    equipment: (e, v) => e.equipment_ids.includes(v),
    muscle: (e, v) => db.exm.some((m) => m.exercise_id === e.id && m.muscle_id === v),
  },
  search: nameHas((e) => e.name),
  sorts: { name: (e) => e.name, category: (e) => e.category, difficulty: (e) => LEVEL_ORDER[e.difficulty], status: (e) => e.status, updated: (e) => e.updated },
});
const MUSCLES: ListSpec<Muscle> = {
  filters: { group: is((m) => m.group) },
  search: (m, q) => `${m.display_name} ${m.common_name}`.toLowerCase().includes(q),
};
const PROGRAMS: ListSpec<StoredProgram> = {
  filters: { level: is((p) => p.level ?? ''), access: is((p) => p.access), status: is((p) => p.status) },
  search: nameHas((p) => p.name),
  sorts: {
    name: (p) => p.name, days: (p) => p.days_per_week, level: (p) => (p.level ? LEVEL_ORDER[p.level] : 9), access: (p) => p.access,
    routines: (p) => p.routines.length, status: (p) => p.status,
  },
};
const FOODS: ListSpec<Food> = {
  filters: { category: is((f) => f.category), diet: (f, v) => (f.diet_tags as string[]).includes(v) },
  search: nameHas((f) => f.display_name),
  sorts: {
    name: (f) => f.display_name, category: (f) => f.category, kcal: (f) => f.per_100g.kcal, protein: (f) => f.per_100g.protein_g,
    carbs: (f) => f.per_100g.carbs_g, fat: (f) => f.per_100g.fat_g,
  },
};
/** By slot, newest start first, as the server lists them; `slot` + `item_id` answer "is this item featured?". */
const newestFirst = (rows: FeaturedItem[]) => [...rows].sort((a, b) => a.slot.localeCompare(b.slot) || b.start.localeCompare(a.start));
const FEATURED: ListSpec<FeaturedItem> = { filters: { slot: is((f) => f.slot), item_id: is((f) => f.item_id) } };

/** Like the server: a food name is unique (case-insensitive); a taken one is 422 `display_name` already_used. */
function checkFoodName(foods: Food[], name: string, selfId: string | null) {
  const n = name.trim().toLowerCase();
  if (foods.some((f) => f.id !== selfId && f.display_name.toLowerCase() === n)) throw invalid({ display_name: { key: 'errors.already_used' } });
}

/** An exercise with its slots' current status (the store keeps the slots in db.media). */
const withMedia = (db: DbShape, e: AdminExercise): AdminExercise => ({ ...e, media: db.media[e.id] ?? pendingMedia() });

/** What uses an exercise (API.md §19 exercises.usage). */
const usageOf = (db: DbShape, id: string) =>
  exerciseUsage(id, db.programs, db.custom, featuredUse(db.featured, 'explore_exercise', id, TODAY) ?? null);

/** Every routine id in use: routine ids are global (API.md §19). */
/** A program as the server returns it: each routine row with its exercise's name and status (AdminRoutineExercise). */
function programView(db: DbShape, p: StoredProgram): AdminProgram {
  const byId = new Map(db.exercises.map((e) => [e.id, e]));
  return {
    ...p,
    routines: p.routines.map((r) => ({
      ...r,
      exercises: r.exercises.map((x) => ({ ...x, name: byId.get(x.exercise_id)?.name ?? x.exercise_id, status: byId.get(x.exercise_id)?.status ?? 'draft' })),
    })),
  };
}

const routineIds = (db: DbShape) => new Set(db.programs.flatMap((p) => p.routines.map((r) => r.id)));

/** A live or scheduled Home program slot blocks Move to draft and Delete (as for exercises). */
function blockFeaturedProgram(featured: FeaturedItem[], p: StoredProgram) {
  const fe = featuredUse(featured, 'home_program', p.id, TODAY);
  if (fe) throw conflict({ key: 'programs.featured_blocked', params: { name: p.name, slot: fe.slot, start: fe.start, end: fe.end } }, { reason: 'featured', featured: fe });
}

export const contentApi: Pick<AdminApi, 'exercises' | 'muscles' | 'mapping' | 'programs' | 'foods' | 'featured'> = {
  exercises: {
    list: (o) => read('exercises', o, ({ db }) => listOf(db.exercises.map((e) => withMedia(db, e)), o, exerciseList(db))),
    ...exerciseToolsApi,
    async bulk(action, ids, o) {
      await simulateRequest(o?.signal);
      const me = caller(getDb());
      guard(me.role, 'exercises', 'publish');
      if (action === 'delete') guard(me.role, 'exercises', 'delete');
      if (!ids.length || ids.length > BULK_MAX_IDS || new Set(ids).size !== ids.length) throw invalid({ ids: { key: 'errors.field_invalid' } });
      // each id runs the single action with all its rules; a blocked one changes nothing and doesn't stop the others
      const out = [];
      for (const id of ids) {
        try {
          await contentApi.exercises[action](id, o);
          out.push({ id, result: 'done' as const, error: null });
        } catch (e) {
          if (!(e instanceof ApiError) || e.kind === 'offline' || e.kind === 'server' || e.kind === 'cancelled') throw e;
          out.push({ id, result: 'blocked' as const, error: e });
        }
      }
      return out;
    },
    exportCsv: (o = {}) => read('exercises', o, ({ db }) => {
      const all = listOf(db.exercises, { ...o, cursor: null, page: undefined, limit: 500 }, exerciseList(db));
      if (all.total > MAX_ROWS) throw invalid({ rows: { key: 'errors.too_large', params: { max: MAX_ROWS } } });
      return toCsv([ALL_COLUMNS, ...all.items.map((e) => exportRecord(db, e))]);
    }).then((text) => new Blob([text], { type: 'text/csv' })),
    get: (id, o) => read('exercises', o, ({ db }) => must(db.exercises.find((e) => e.id === id))),
    usage: (id, o) => read('exercises', o, ({ db }) => usageOf(db, id)),
    create: (input, o) => write('exercises', 'create', o, ({ db, me, audit }) => {
      const er = validateExercise(input, db.exercises, null, false);
      if (hasErrors(er)) throw invalid(er);
      const id = newId(input.slug, (x) => db.exercises.some((e) => e.id === x), 'exercise');
      const ex = { ...cleanExercise(input, false), id, status: 'draft' as const, updated: TODAY, updated_by: me.userId, thumbnail: null, media: pendingMedia(), media_status: 'pending' };
      db.exercises.push(ex);
      db.media[id] = pendingMedia();
      audit('exercise.create', { type: 'exercise', id });
      return ex;
    }),
    update: (id, input, o) => write('exercises', 'edit', o, ({ db, me, audit }) => {
      const e = must(db.exercises.find((x) => x.id === id));
      const full = e.status === 'published';
      const er = validateExercise(input, db.exercises, id, full);
      if (hasErrors(er)) throw invalid(er);
      Object.assign(e, cleanExercise(input, full), { id: e.id, status: e.status, updated: TODAY, updated_by: me.userId });
      audit('exercise.edit', { type: 'exercise', id });
      return e;
    }),
    publish: (id, o) => write('exercises', 'publish', o, ({ db, audit }) => {
      const e = must(db.exercises.find((x) => x.id === id));
      const er = validateExercise(exerciseToInput(e), db.exercises, id, true);
      if (hasErrors(er)) throw new ApiError('validation', { fields: er, message: { key: 'exercises.publish_incomplete' } });
      if (!db.exm.some((m) => m.exercise_id === id && m.role === 'primary')) throw conflict({ key: 'exercises.validation.publish_needs_mapping' }, { reason: 'no_primary_muscle' });
      if (e.status !== 'published') { e.status = 'published'; e.updated = TODAY; audit('exercise.publish', { type: 'exercise', id }); }
      return e;
    }),
    unpublish: (id, o) => write('exercises', 'publish', o, ({ db, audit }) => {
      const e = must(db.exercises.find((x) => x.id === id));
      const fe = featuredUse(db.featured, 'explore_exercise', id, TODAY);
      if (fe) throw conflict({ key: 'exercises.featured_blocked', params: { name: e.name, slot: fe.slot, start: fe.start, end: fe.end } }, { reason: 'featured', featured: fe });
      const pub = usageOf(db, id).programs.filter((p) => p.status === 'published');
      if (pub.length) throw conflict({ key: 'exercises.unpublish_blocked_programs', count: pub.length, params: { list: pub.map((p) => p.name).join(', ') } }, { reason: 'published_programs', programs: pub.map((p) => ({ id: p.id, name: p.name })) });
      if (e.status !== 'draft') { e.status = 'draft'; e.updated = TODAY; audit('exercise.unpublish', { type: 'exercise', id }); }
      return e;
    }),
    delete: (id, o) => write('exercises', 'delete', o, ({ db, audit }) => {
      const e = must(db.exercises.find((x) => x.id === id));
      const fe = featuredUse(db.featured, 'explore_exercise', id, TODAY);
      if (fe) throw conflict({ key: 'exercises.featured_blocked', params: { name: e.name, slot: fe.slot, start: fe.start, end: fe.end } }, { reason: 'featured', featured: fe });
      const u = usageOf(db, id);
      if (u.any) throw conflict({ key: 'exercises.delete_blocked_title', params: { name: e.name } }, { reason: 'in_use', usage: u });
      db.exercises = db.exercises.filter((x) => x.id !== id);
      db.exm = db.exm.filter((m) => m.exercise_id !== id);
      delete db.media[id];
      audit('exercise.delete', { type: 'exercise', id, name: e.name });
    }),
  },

  muscles: {
    list: (o) => read('muscles', o, ({ db }) => listOf([...db.muscles].sort((a, b) => a.id.localeCompare(b.id)), o, MUSCLES)),
    get: (id, o) => read('muscles', o, ({ db }) => must(db.muscles.find((m) => m.id === id))),
    update: (id, input, o) => write('muscles', 'edit', o, ({ db, audit }) => {
      const m = must(db.muscles.find((x) => x.id === id));
      const er = validateMuscle(input, id, new Set(db.muscles.map((x) => x.id)));
      if (!db.groups.some((g) => g.id === input.group)) er.group ??= { key: 'muscles.validation.group_required' };
      if (hasErrors(er)) throw invalid(er);
      Object.assign(m, {
        display_name: input.display_name.trim(), common_name: input.common_name.trim(), group: input.group, location: input.location.trim(),
        primary_function: input.primary_function.trim(), secondary_function: input.secondary_function.trim() || null, related: [...input.related],
        updated_at: nowIst(),
      });
      audit('muscle.edit', { type: 'muscle', id });
      return m;
    }),
    groups: (o) => read('muscles', o, ({ db }) => [...db.groups].sort((a, b) => a.order - b.order).map((g) => groupView(db, g))),
    createGroup: (name, order, o) => write('muscles', 'create', o, ({ db, audit }) => {
      const n = checkGroupName(db.groups, name, null);
      const id = newId(n, (x) => db.groups.some((g) => g.id === x), 'group');
      const g = { id, display_name: n, order: Number(order) || Math.max(0, ...db.groups.map((x) => x.order)) + 1 };
      db.groups.push(g);
      audit('muscle_group.create', { type: 'muscle_group', id });
      return groupView(db, g);
    }),
    renameGroup: (id, name, o) => write('muscles', 'edit', o, ({ db, audit }) => {
      const g = must(db.groups.find((x) => x.id === id));
      const n = checkGroupName(db.groups, name, id);
      if (g.display_name !== n) { g.display_name = n; audit('muscle_group.edit', { type: 'muscle_group', id, name: n }); }
      return groupView(db, g);
    }),
    deleteGroup: (id, o) => write('muscles', 'delete', o, ({ db, audit }) => {
      const g = must(db.groups.find((x) => x.id === id));
      if (SEED_GROUP_IDS.has(id)) throw conflict({ key: 'muscles.group_delete_builtin', params: { name: g.display_name } }, { reason: 'builtin_group' });
      const n = db.muscles.filter((m) => m.group === id).length;
      if (n) throw conflict({ key: 'muscles.group_delete_not_empty', count: n, params: { name: g.display_name } }, { reason: 'group_not_empty' });
      db.groups = db.groups.filter((x) => x.id !== id);
      audit('muscle_group.delete', { type: 'muscle_group', id, name: g.display_name });
    }),
    summary: (o) => read('muscles', o, ({ db }) => {
      const out: Record<string, MuscleSummary> = {};
      for (const m of db.muscles) out[m.id] = { exercises: 0 };
      for (const x of db.exm) if (out[x.muscle_id]) out[x.muscle_id].exercises += 1;
      return out;
    }),
  },

  mapping: {
    get: (exerciseId, o) => read('mapping', o, ({ db }) => { must(db.exercises.find((e) => e.id === exerciseId)); return mappingOf(db.exm, exerciseId); }),
    save: (exerciseId, input, o) => write('mapping', 'edit', o, ({ db, audit }) => {
      must(db.exercises.find((e) => e.id === exerciseId));
      const er = validateMapping(input, new Set(db.muscles.map((m) => m.id)));
      if (hasErrors(er)) throw invalid(er);
      db.exm = db.exm.filter((m) => m.exercise_id !== exerciseId).concat(
        [...new Set(input.primary)].map((id) => ({ exercise_id: exerciseId, muscle_id: id, role: 'primary' as const })),
        [...new Set(input.secondary)].map((id) => ({ exercise_id: exerciseId, muscle_id: id, role: 'secondary' as const })),
      );
      audit('mapping.edit', { type: 'exercise', id: exerciseId });
      return mappingOf(db.exm, exerciseId);
    }),
  },

  programs: {
    // routines may only use exercises from the exercise list (checked on create, update and publish)
    list: (o) => read('programs', o, ({ db }) => {
      const page = listOf(db.programs, o, PROGRAMS);
      return { ...page, items: page.items.map((p) => programView(db, p)) };
    }),
    summary: (o) => read('programs', o, ({ db }) => ({
      total: db.programs.length,
      published: db.programs.filter((p) => p.status === 'published').length,
      draft: db.programs.filter((p) => p.status === 'draft').length,
      premium: db.programs.filter((p) => p.access === 'premium').length,
    })),
    get: (id, o) => read('programs', o, ({ db }) => programView(db, must(db.programs.find((p) => p.id === id)))),
    create: (input, o) => write('programs', 'create', o, ({ db, audit }) => {
      const er = { ...validateProgram(input), ...unknownExercises(db, input.routines) };
      if (hasErrors(er)) throw invalid(er);
      const id = newId(input.name, (x) => db.programs.some((p) => p.id === x), 'program');
      const p: StoredProgram = { ...cleanProgram(input, id, routineIds(db)), id, status: 'draft' };
      db.programs.push(p);
      audit('program.create', { type: 'program', id });
      return programView(db, p);
    }),
    update: (id, input, o) => write('programs', 'edit', o, ({ db, audit }) => {
      const p = must(db.programs.find((x) => x.id === id));
      const er = { ...validateProgram(input), ...unknownExercises(db, input.routines) };
      if (hasErrors(er)) throw invalid(er);
      Object.assign(p, cleanProgram(input, p.id, routineIds(db)), { id: p.id, status: p.status });
      audit('program.edit', { type: 'program', id });
      return programView(db, p);
    }),
    publish: (id, o) => write('programs', 'publish', o, ({ db, audit }) => {
      const p = must(db.programs.find((x) => x.id === id));
      const unknown = unknownExercises(db, p.routines);
      if (hasErrors(unknown)) throw invalid(unknown);
      const draft = p.routines.flatMap((r) => r.exercises).map((e) => db.exercises.find((x) => x.id === e.exercise_id)).find((e) => e && e.status === 'draft');
      if (draft) throw conflict({ key: 'programs.validation.draft_exercise', params: { name: draft.name } }, { reason: 'draft_exercise' });
      if (p.status !== 'published') { p.status = 'published'; audit('program.publish', { type: 'program', id }); }
      return programView(db, p);
    }),
    unpublish: (id, o) => write('programs', 'publish', o, ({ db, audit }) => {
      const p = must(db.programs.find((x) => x.id === id));
      blockFeaturedProgram(db.featured, p);
      if (p.status !== 'draft') { p.status = 'draft'; audit('program.unpublish', { type: 'program', id }); }
      return programView(db, p);
    }),
    delete: (id, o) => write('programs', 'delete', o, ({ db, audit }) => {
      const p = must(db.programs.find((x) => x.id === id));
      blockFeaturedProgram(db.featured, p);
      db.programs = db.programs.filter((x) => x.id !== id);
      audit('program.delete', { type: 'program', id, name: p.name });
    }),
  },

  foods: {
    list: (o) => read('nutrition', o, ({ db }) => listOf(db.foods, o, FOODS)),
    summary: (o) => read('nutrition', o, ({ db }) => {
      const tagged = (tag: string) => db.foods.filter((f) => (f.diet_tags as string[]).includes(tag)).length;
      return { total: db.foods.length, veg: tagged('veg'), vegan: tagged('vegan'), egg: tagged('egg'), non_veg: tagged('non_veg') };
    }),
    get: (id, o) => read('nutrition', o, ({ db }) => must(db.foods.find((f) => f.id === id))),
    create: (input, o) => write('nutrition', 'create', o, ({ db, audit }) => {
      const er = validateFood(input);
      if (hasErrors(er)) throw invalid(er);
      checkFoodName(db.foods, input.display_name, null);
      const id = newId(input.display_name, (x) => db.foods.some((f) => f.id === x), 'food');
      const f = { id, ...cleanFood(input) };
      db.foods.push(f);
      audit('food.create', { type: 'food', id });
      return f;
    }),
    update: (id, input, o) => write('nutrition', 'edit', o, ({ db, audit }) => {
      const f = must(db.foods.find((x) => x.id === id));
      const er = validateFood(input);
      if (hasErrors(er)) throw invalid(er);
      checkFoodName(db.foods, input.display_name, id);
      Object.assign(f, cleanFood(input));
      audit('food.edit', { type: 'food', id });
      return f;
    }),
    delete: (id, o) => write('nutrition', 'delete', o, ({ db, audit }) => {
      const f = must(db.foods.find((x) => x.id === id));
      const fe = featuredUse(db.featured, 'nutrition_food', id, TODAY);
      if (fe) throw conflict({ key: 'nutrition.delete_blocked_featured', params: { name: f.display_name, start: fe.start, end: fe.end } }, { reason: 'featured', featured: fe });
      db.foods = db.foods.filter((x) => x.id !== id);
      audit('food.delete', { type: 'food', id, name: f.display_name });
    }),
  },

  featured: {
    list: (o) => read('featured', o, ({ db }) => listOf(newestFirst(db.featured).map((f) => featuredRow(db, f)), o, FEATURED)),
    create: (input, o) => write('featured', 'create', o, ({ db, audit }) => {
      checkFeatured(db, input);
      db.seq += 1;
      const item = { ...input, id: `f_new_${db.seq}` };
      db.featured.push(item);
      audit('featured.create', { type: 'featured', id: item.id });
      return item;
    }),
    update: (id, input, o) => write('featured', 'edit', o, ({ db, audit }) => {
      const f = must(db.featured.find((x) => x.id === id));
      checkFeatured(db, input, id);
      Object.assign(f, input, { id });
      audit('featured.edit', { type: 'featured', id });
      return f;
    }),
    remove: (id, o) => write('featured', 'delete', o, ({ db, audit }) => {
      const f = must(db.featured.find((x) => x.id === id));
      db.featured = db.featured.filter((x) => x.id !== id);
      audit('featured.delete', { type: 'featured', id, name: itemName(db, f.slot, f.item_id) });
      return f;
    }),
    restore: (item, o) => write('featured', 'create', o, ({ db, audit }) => {
      const clash = featuredClash(db.featured, item.slot, item.start, item.end, item.id);
      if (clash) throw conflict({ key: 'toast.undo_clash', params: { name: itemName(db, clash.slot, clash.item_id) } }, { reason: 'undo_clash', clash: clash.id });
      db.featured.push({ ...item });
      audit('featured.create', { type: 'featured', id: item.id, name: itemName(db, item.slot, item.item_id) });
      return item;
    }),
  },

};
