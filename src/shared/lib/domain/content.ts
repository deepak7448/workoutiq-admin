/* Content rules, ported from the prototype (fitzone-admin-v1.html) so forms and the API agree. Each validator
   returns field path -> Msg (a copy key + params); an empty object means valid. Field paths are the API's one style
   (API.md §2), the same the server sends back: 'name', 'movement_steps[2]', 'routines[0].exercises', 'portions[1].grams'. */
import type { Msg } from '@/shared/lib/api/errors';
import { fieldPath } from '@/shared/lib/fieldPaths';
import type { AdminExercise, AdminProgram } from '@/shared/types/admin';
import type { FeaturedItem, FeaturedSlotId, Food, Id, Routine, UploadLimit, Weekday } from '@/shared/types/data';

export type FieldErrors = Record<string, Msg>;

/** The server's rules: a slug is ^[a-z0-9]+(-[a-z0-9]+)*$ up to 80 characters (ExerciseInput); an id is the slug's
    words joined by "_", up to 60 (content.py key_from). */
export const SLUG_MAX = 80;
export const ID_MAX = 60;

/** "Crème brûlée, 2×!" -> "creme-brulee-2" (a slug) or, with sep "_", "creme_brulee_2" (an id): accents dropped,
    ASCII letters and digits kept, anything else one separator. */
export function slugify(text: string, sep: '-' | '_' = '-', max = SLUG_MAX): string {
  const words = text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return words.join(sep).slice(0, max).replace(/[-_]+$/, '');
}

// ---- exercises -----------------------------------------------------------------------------------------------
export const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'] as const;
export const EXERCISE_TYPES = ['compound', 'isolation', 'stretching', 'cardio'] as const;
export const RX_SETS = /^(10|[1-9])(\s?[–-]\s?(10|[1-9]))?$/;
export const RX_REPS = /^\d+(\s?[–-]\s?\d+)?(\s.*)?$/;
export const RX_REST = /^\d+(\s?[–-]\s?\d+)?\s?s$/;
export const RX_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export type ExerciseInput = Omit<AdminExercise, 'id' | 'status' | 'updated' | 'updated_by' | 'thumbnail' | 'media' | 'media_status' | 'unlisted_equipment' | 'difficulty' | 'exercise_type' | 'equipment_match'> & {
  unlisted_equipment: string;
  difficulty: AdminExercise['difficulty'] | '';
  exercise_type: AdminExercise['exercise_type'] | '';
  equipment_match: AdminExercise['equipment_match'];
};

export const blankExercise = (): ExerciseInput => ({
  name: '', slug: '', category: '', description: '', difficulty: '', exercise_type: '', equipment_ids: [], equipment_match: 'all',
  unlisted_equipment: '', starting_position: '', movement_steps: [''], breathing: '', common_mistakes: [], safety: [''],
  recommended_sets: '', recommended_reps: '', recommended_rest: '',
});

/** A draft needs a name (and slug), a category, a difficulty and a type (the server never stores them empty, user
    decision 2026-12-11); `full` (publish, or editing a published exercise) checks everything. */
export function validateExercise(d: ExerciseInput, others: Pick<AdminExercise, 'id' | 'name' | 'slug'>[], selfId: Id | null, full: boolean): FieldErrors {
  const er: FieldErrors = {};
  const name = d.name.trim();
  if (!name) er.name = { key: 'exercises.validation.name_required' };
  else if (name.length > 60) er.name = { key: 'exercises.validation.name_too_long' };
  else if (others.some((e) => e.id !== selfId && e.name.toLowerCase() === name.toLowerCase())) er.name = { key: 'exercises.validation.name_taken', params: { name } };
  if (!RX_SLUG.test(d.slug)) er.slug = { key: 'exercises.validation.slug_format' };
  else if (others.some((e) => e.id !== selfId && e.slug === d.slug)) er.slug = { key: 'exercises.validation.slug_taken' };
  if (!d.category) er.category = { key: 'exercises.validation.category_required' };
  if (!d.difficulty) er.difficulty = { key: 'exercises.validation.difficulty_required' };
  if (!d.exercise_type) er.exercise_type = { key: 'exercises.validation.type_required' };
  if (!full) return er;
  if (!d.description.trim()) er.description = { key: 'exercises.validation.description_required' };
  if (!d.equipment_ids.length) er.equipment_ids = { key: 'exercises.validation.equipment_required' };
  if (!d.starting_position.trim()) er.starting_position = { key: 'exercises.validation.starting_position_required' };
  if (!d.movement_steps.length) er.movement_steps = { key: 'exercises.validation.steps_required' };
  d.movement_steps.forEach((s, i) => { if (!s.trim()) er[fieldPath('movement_steps', i)] = { key: 'exercises.validation.step_empty', params: { n: i + 1 } }; });
  if (!d.breathing.trim()) er.breathing = { key: 'exercises.validation.breathing_required' };
  if (!d.safety.some((s) => s.trim())) er.safety = { key: 'exercises.validation.safety_required' };
  if (!RX_SETS.test(d.recommended_sets.trim())) er.recommended_sets = { key: 'exercises.validation.sets_range' };
  if (!RX_REPS.test(d.recommended_reps.trim())) er.recommended_reps = { key: 'exercises.validation.reps_format' };
  if (!RX_REST.test(d.recommended_rest.trim())) er.recommended_rest = { key: 'exercises.validation.rest_format' };
  return er;
}

/** The editable fields of an exercise, and nothing else (the server refuses unknown body fields). */
export const exerciseToInput = (e: AdminExercise): ExerciseInput => ({
  name: e.name, slug: e.slug, category: e.category, description: e.description, difficulty: e.difficulty, exercise_type: e.exercise_type,
  equipment_ids: e.equipment_ids, equipment_match: e.equipment_match, unlisted_equipment: e.unlisted_equipment ?? '',
  starting_position: e.starting_position, movement_steps: e.movement_steps, breathing: e.breathing, common_mistakes: e.common_mistakes,
  safety: e.safety, recommended_sets: e.recommended_sets, recommended_reps: e.recommended_reps, recommended_rest: e.recommended_rest,
});

/** What uses an exercise (API.md §19 exercises.usage). */
export interface ExerciseUsage {
  programs: { id: Id; name: string; status: AdminProgram['status']; routines: string[] }[];
  /** How many people's own routines use it (a count: their routine names are personal). They block delete, not Move
      to draft. */
  custom: number;
  any: boolean;
  /** The live or scheduled featured entry showing it. */
  featured: FeaturedItem | null;
}
// ---- exercise <-> muscle mapping ----------------------------------------------------------------------------
export interface MappingInput { primary: Id[]; secondary: Id[] }
/** At least one primary; a muscle can't be both; muscles come from the muscle list only. */
export function validateMapping(d: MappingInput, muscleIds: { has(id: Id): boolean }): FieldErrors {
  const er: FieldErrors = {};
  if (!d.primary.length) er.primary = { key: 'mapping.rule_primary_required' };
  if (d.secondary.some((id) => d.primary.includes(id))) er.secondary = { key: 'mapping.rule_no_overlap' };
  if ([...d.primary, ...d.secondary].some((id) => !muscleIds.has(id))) er.primary = { key: 'mapping.rule_unknown_muscle' };
  return er;
}

// ---- muscles ---------------------------------------------------------------------------------------------------
export interface MuscleInput { display_name: string; common_name: string; group: Id; location: string; primary_function: string; secondary_function: string; related: Id[] }
/** `muscleIds`: the known muscles (the 3D body's manifest in the admin, the muscle table on the server). */
export function validateMuscle(d: MuscleInput, selfId: Id, muscleIds: { has(id: Id): boolean }): FieldErrors {
  const er: FieldErrors = {};
  if (!d.display_name.trim()) er.display_name = { key: 'muscles.validation.name_required' };
  if (!d.group) er.group = { key: 'muscles.validation.group_required' };
  if (!d.location.trim()) er.location = { key: 'muscles.validation.location_required' };
  if (!d.primary_function.trim()) er.primary_function = { key: 'muscles.validation.primary_function_required' };
  if (d.related.includes(selfId)) er.related = { key: 'muscles.validation.related_self' };
  else if (d.related.some((id) => !muscleIds.has(id))) er.related = { key: 'muscles.validation.related_unknown' };
  return er;
}

// ---- programs --------------------------------------------------------------------------------------------------
export const WEEKDAYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
/** Estimated minutes from sets and rest (labelled an estimate in the UI). */
export const estMinutes = (r: Pick<Routine, 'exercises'>) =>
  Math.max(5, Math.ceil(r.exercises.reduce((a, e) => a + (Number(e.sets) || 0) * (40 + (Number(e.rest_s) || 0)), 0) / 60 / 5) * 5);

/** A routine as sent (API.md §19): a new one has id null and the server gives it the next free `{program}_r{n}`;
    routine ids are global and never reused. estimated_minutes is ignored by the server (it works it out). */
export type RoutineInput = Omit<Routine, 'id' | 'estimated_minutes'> & { id: Id | null; estimated_minutes?: number };
/** A schedule day names a saved routine by id, or a new one by its place in `routines` (0-based). */
export interface ScheduleInput { day: Weekday; routine_id?: Id | null; routine_index?: number | null }
export type ProgramInput = Omit<AdminProgram, 'id' | 'status' | 'weeks' | 'days_per_week' | 'level' | 'routines' | 'schedule'> & {
  weeks: number | '' | null; days_per_week: number | string; level: AdminProgram['level'] | '';
  routines: RoutineInput[]; schedule: ScheduleInput[];
};
const isIntIn = (n: unknown, min: number, max: number) => typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;

/** Program rules shared by the editor and the API: required fields, schedule = days per week, and every exercise
    row in range (sets 1–10, reps 1–40 characters, rest 0–600 s; weeks 1–52 or empty). */
export function validateProgram(d: ProgramInput): FieldErrors {
  const er: FieldErrors = {};
  if (d.weeks != null && d.weeks !== '' && !isIntIn(d.weeks, 1, 52)) er.weeks = { key: 'programs.validation.weeks_range' };
  if (!d.name.trim()) er.name = { key: 'programs.validation.name_required' };
  if (!d.level) er.level = { key: 'programs.validation.level_required' };
  const days = Number(d.days_per_week);
  if (!(days >= 1 && days <= 7) || !Number.isInteger(days)) er.days_per_week = { key: 'programs.validation.days_range' };
  if (!d.access) er.access = { key: 'programs.validation.access_required' };
  if (!d.routines.length) er.routines = { key: 'programs.validation.routine_required' };
  d.routines.forEach((rt, i) => {
    if (!rt.name.trim()) er[fieldPath('routines', i, 'name')] = { key: 'programs.validation.routine_name_required' };
    if (!rt.exercises.length) er[fieldPath('routines', i, 'exercises')] = { key: 'programs.validation.routine_exercise_required', params: { name: rt.name || i + 1 } };
    rt.exercises.forEach((e, ei) => {
      const base = fieldPath('routines', i, 'exercises', ei);
      if (!isIntIn(e.sets, 1, 10)) er[`${base}.sets`] = { key: 'programs.validation.sets_range' };
      const reps = typeof e.reps === 'string' ? e.reps.trim() : '';
      if (!reps || reps.length > 40) er[`${base}.reps`] = { key: 'programs.validation.reps_required' };
      if (!isIntIn(e.rest_s, 0, 600)) er[`${base}.rest_s`] = { key: 'programs.validation.rest_range' };
    });
  });
  const n = d.schedule.filter((s) => s.routine_id || s.routine_index != null).length;
  if (!er.days_per_week && n !== days) er.schedule = { key: 'programs.validation.schedule_mismatch', params: { n, days } };
  return er;
}

// ---- foods -----------------------------------------------------------------------------------------------------
export interface FoodInput {
  display_name: string; category: string; state: string;
  kcal: number | string; protein_g: number | string; carbs_g: number | string; fat_g: number | string;
  /** approx / basis / flag: the seed's provenance for a serving (foods.json); kept on save when well-formed. */
  portions: { id?: string; label: string; grams: number | string; approx?: boolean; basis?: string; flag?: string }[];
  diet_tags: Food['diet_tags']; source: string;
}
const MACRO_MAX: [keyof FoodInput, number][] = [['kcal', 900], ['protein_g', 100], ['carbs_g', 100], ['fat_g', 100]];
/** A unique name is the server's check (422 `display_name` already_used): only it sees every food. */
export function validateFood(d: FoodInput): FieldErrors {
  const er: FieldErrors = {};
  if (!d.display_name.trim()) er.display_name = { key: 'nutrition.validation.name_required' };
  if (!d.category) er.category = { key: 'nutrition.validation.category_required' };
  for (const [k, max] of MACRO_MAX) {
    const v = d[k] as number | string;
    if (v === '' || v == null || Number.isNaN(Number(v))) er[k] = { key: 'nutrition.validation.number_required' };
    else if (Number(v) < 0 || Number(v) > max) er[k] = { key: 'nutrition.validation.number_range', params: { max } };
  }
  if (!er.protein_g && !er.carbs_g && !er.fat_g && Number(d.protein_g) + Number(d.carbs_g) + Number(d.fat_g) > 100) er.macros = { key: 'nutrition.validation.macros_over_100' };
  d.portions.forEach((p, i) => {
    if (!String(p.label).trim()) er[fieldPath('portions', i, 'label')] = { key: 'nutrition.validation.portion_label_required' };
    const g = Number(p.grams);
    if (!(g >= 1 && g <= 1000)) er[fieldPath('portions', i, 'grams')] = { key: 'nutrition.validation.portion_grams_range' };
  });
  if (!d.diet_tags.length) er.diet_tags = { key: 'nutrition.validation.diet_tag_required' };
  if (!d.source.trim()) er.source = { key: 'nutrition.validation.source_required' };
  return er;
}
/** Warning, not a block (copy_admin notes.warnings): energy more than 15 % away from 4/4/9 per gram. */
export function kcalMismatch(d: Pick<FoodInput, 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g'>): Msg | null {
  const expected = Math.round(4 * Number(d.protein_g) + 4 * Number(d.carbs_g) + 9 * Number(d.fat_g));
  const kcal = Number(d.kcal);
  if (!expected || Number.isNaN(kcal) || Number.isNaN(expected)) return null;
  return Math.abs(kcal - expected) / expected > 0.15 ? { key: 'nutrition.validation.kcal_mismatch', params: { expected } } : null;
}

// ---- featured ----------------------------------------------------------------------------------------------------
export type FeaturedState = 'live' | 'scheduled' | 'ended';
export const featuredState = (f: Pick<FeaturedItem, 'start' | 'end'>, today: string): FeaturedState =>
  f.end < today ? 'ended' : f.start > today ? 'scheduled' : 'live';
/** The live or scheduled entry that features this item (it blocks delete / Move to draft). */
export const featuredUse = (all: FeaturedItem[], slot: FeaturedSlotId, itemId: Id, today: string) =>
  all.find((f) => f.slot === slot && f.item_id === itemId && f.end >= today);

// ---- uploads ---------------------------------------------------------------------------------------------------
export interface FileFacts { name: string; type: string; size_mb: number; px?: number | null; seconds?: number | null }
const baseName = (n: string) => n.toLowerCase().replace(/ \(simulated.*\)$/, '');
const extOk = (lim: UploadLimit, f: FileFacts) => lim.extensions.some((ext) => baseName(f.name).endsWith(ext)) && (!f.type || lim.types.includes(f.type));

/** Image / video checks before anything is uploaded (`lim` from uploadLimitsFrom: the saved uploads setting). */
export function validateMediaFile(kind: 'image' | 'video', f: FileFacts, lim: UploadLimit): Msg | null {
  const types = lim.extensions.join(', ');
  if (!extOk(lim, f)) return { key: kind === 'image' ? 'media.error_image_type' : 'media.error_video_type', params: { types } };
  if (f.size_mb > lim.max_mb) return { key: kind === 'image' ? 'media.error_image_too_big' : 'media.error_video_too_big', params: { size_mb: f.size_mb, max_mb: lim.max_mb } };
  if (kind === 'image' && f.px != null && lim.min_px != null && f.px < lim.min_px) return { key: 'media.error_image_too_small', params: { px: f.px, min_px: lim.min_px } };
  if (kind === 'video' && f.seconds != null && lim.max_seconds != null && f.seconds > lim.max_seconds) return { key: 'media.error_video_too_long', params: { seconds: f.seconds, max_seconds: lim.max_seconds } };
  return null;
}

// ---- app config --------------------------------------------------------------------------------------------------
export { validateMaintenance, validateMinVersion } from './config';
