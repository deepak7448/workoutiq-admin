/* The program editor's form state and rules (pure, no React). Inputs are kept as typed text and turned into a
   ProgramInput only on submit, so a half-typed number never becomes NaN in the store. Validation is the shared
   validateProgram (the API runs the same rules, row ranges included) on the payload the form would send. */
import { estMinutes, validateProgram, WEEKDAYS, type FieldErrors, type ProgramInput, type ScheduleInput } from '@/shared/lib/domain/content';
import type { AdminExercise, AdminProgram } from '@/shared/types/admin';
import type { Access, Difficulty, Id, ScheduleDay } from '@/shared/types/data';
import { fieldId as fid } from '@/shared/lib/fieldPaths';

/** What a picked exercise gives a new routine row: its name and its recommended sets, reps and rest. */
export interface ExerciseLite { id: Id; name: string; sets: number; reps: string; rest: number }
export const toExerciseLite = (e: AdminExercise): ExerciseLite => ({
  id: e.id,
  name: e.name,
  sets: clampInt(parseInt(e.recommended_sets, 10), 1, 10, 3),
  reps: (e.recommended_reps || '').replace(/ .*$/, ''),
  rest: clampInt(parseInt(e.recommended_rest, 10), 0, 600, 60),
});

/** `name`: the exercise's name (shown only; the program sends ids). */
export interface RowDraft { key: number; exercise_id: Id; name: string; sets: string; reps: string; rest_s: string; notes: string | null }
/** `id` is the server's for a saved routine; a routine added here has a local id (`r2`) that is never sent (isNew). */
export interface RoutineDraft { id: Id; isNew: boolean; name: string; focus: string; exercises: RowDraft[] }
export interface ProgramDraft {
  name: string; category_id: Id; level: Difficulty | ''; weeks: string; days_per_week: string; access: Access;
  description: string; schedule: ScheduleDay[]; routines: RoutineDraft[];
}
export interface EditorState { draft: ProgramDraft; dirty: boolean; seq: number }

export type TopField = 'name' | 'category_id' | 'level' | 'weeks' | 'days_per_week' | 'access' | 'description';
export type RowField = 'sets' | 'reps' | 'rest_s';
export type EditorAction =
  | { type: 'set'; field: TopField; value: string }
  | { type: 'day'; index: number; routineId: Id | null }
  | { type: 'routine'; ri: number; field: 'name' | 'focus'; value: string }
  | { type: 'add_routine' }
  | { type: 'remove_routine'; ri: number }
  /** A copy of routine `ri` right after it, called `name` (a new routine: a local id, fresh row keys). */
  | { type: 'duplicate_routine'; ri: number; name: string }
  | { type: 'add_exercise'; ri: number; ex: ExerciseLite }
  | { type: 'remove_exercise'; ri: number; ei: number }
  | { type: 'row'; ri: number; ei: number; field: RowField; value: string }
  | { type: 'reset'; program: AdminProgram | null };

function clampInt(n: number, min: number, max: number, fallback: number) {
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
}

export function initEditor(p: AdminProgram | null): EditorState {
  if (!p) {
    return {
      dirty: false, seq: 0,
      draft: {
        name: '', category_id: '', level: '', weeks: '', days_per_week: '3', access: 'free', description: '',
        schedule: WEEKDAYS.map((day) => ({ day, routine_id: null })),
        routines: [{ id: 'r1', isNew: true, name: '', focus: '', exercises: [] }],
      },
    };
  }
  let seq = 0;
  const routines = p.routines.map((r) => ({
    id: r.id, isNew: false, name: r.name, focus: r.focus,
    exercises: r.exercises.map((e) => ({ key: ++seq, exercise_id: e.exercise_id, name: e.name, sets: String(e.sets), reps: e.reps, rest_s: String(e.rest_s), notes: e.notes })),
  }));
  // a stored schedule always has the seven days in order; rebuild it so bad data can't drop a day
  const byDay = new Map(p.schedule.map((s) => [s.day, s.routine_id]));
  return {
    dirty: false, seq,
    draft: {
      name: p.name, category_id: p.category_id ?? '', level: p.level, weeks: p.weeks == null ? '' : String(p.weeks),
      days_per_week: String(p.days_per_week), access: p.access, description: p.description ?? '',
      schedule: WEEKDAYS.map((day) => ({ day, routine_id: byDay.get(day) ?? null })), routines,
    },
  };
}

/** A local id for a routine added here (`r2`), not taken by any routine in the draft. */
function newRoutineId(routines: RoutineDraft[]): Id {
  const taken = new Set(routines.map((r) => r.id));
  let n = routines.length + 1;
  while (taken.has(`r${n}`)) n++;
  return `r${n}`;
}

const patchRoutine = (d: ProgramDraft, ri: number, fn: (r: RoutineDraft) => RoutineDraft): ProgramDraft =>
  ({ ...d, routines: d.routines.map((r, i) => (i === ri ? fn(r) : r)) });

/** Immutable updates: an edit replaces only the routine it touches, so memoised routine cards skip re-rendering. */
export function editorReducer(s: EditorState, a: EditorAction): EditorState {
  const d = s.draft;
  const next = (draft: ProgramDraft, seq = s.seq): EditorState => ({ draft, dirty: true, seq });
  switch (a.type) {
    case 'reset': return initEditor(a.program);
    case 'set': return next({ ...d, [a.field]: a.value });
    case 'day': return next({ ...d, schedule: d.schedule.map((x, i) => (i === a.index ? { ...x, routine_id: a.routineId } : x)) });
    case 'routine': return next(patchRoutine(d, a.ri, (r) => ({ ...r, [a.field]: a.value })));
    case 'add_routine':
      return next({ ...d, routines: [...d.routines, { id: newRoutineId(d.routines), isNew: true, name: '', focus: '', exercises: [] }] });
    case 'duplicate_routine': {
      const source = d.routines[a.ri];
      if (!source) return s;
      let seq = s.seq;
      const copy: RoutineDraft = { ...source, id: newRoutineId(d.routines), isNew: true, name: a.name, exercises: source.exercises.map((x) => ({ ...x, key: ++seq })) };
      return next({ ...d, routines: d.routines.toSpliced(a.ri + 1, 0, copy) }, seq);
    }
    case 'remove_routine': {
      const gone = d.routines[a.ri];
      if (!gone) return s;
      return next({
        ...d,
        routines: d.routines.filter((_, i) => i !== a.ri),
        schedule: d.schedule.map((x) => (x.routine_id === gone.id ? { ...x, routine_id: null } : x)),
      });
    }
    case 'add_exercise': {
      const row: RowDraft = { key: s.seq + 1, exercise_id: a.ex.id, name: a.ex.name, sets: String(a.ex.sets), reps: a.ex.reps, rest_s: String(a.ex.rest), notes: null };
      return next(patchRoutine(d, a.ri, (r) => ({ ...r, exercises: [...r.exercises, row] })), s.seq + 1);
    }
    case 'remove_exercise': return next(patchRoutine(d, a.ri, (r) => ({ ...r, exercises: r.exercises.filter((_, i) => i !== a.ei) })));
    case 'row': return next(patchRoutine(d, a.ri, (r) => ({ ...r, exercises: r.exercises.map((x, i) => (i === a.ei ? { ...x, [a.field]: a.value } : x)) })));
  }
}

const num = (v: string) => (v.trim() === '' ? Number.NaN : Number(v));

/** Minutes estimate of a routine being edited (programs.json estimated_minutes_note). */
export const routineMinutes = (r: RoutineDraft) =>
  estMinutes({ exercises: r.exercises.map((e) => ({ exercise_id: e.exercise_id, sets: num(e.sets) || 0, reps: e.reps, rest_s: num(e.rest_s) || 0, notes: e.notes })) });

/** A day of the schedule as sent: a saved routine by id, a new one by its place in the list (its local id stays here). */
function scheduleDay(routines: RoutineDraft[], x: ScheduleDay): ScheduleInput {
  if (!x.routine_id) return { day: x.day, routine_id: null };
  const index = routines.findIndex((r) => r.id === x.routine_id);
  return routines[index]?.isNew ? { day: x.day, routine_index: index } : { day: x.day, routine_id: x.routine_id };
}

/** The API payload. Only called after validateDraft passed, so every number is in range. */
export function toInput(d: ProgramDraft): ProgramInput {
  return {
    name: d.name, category_id: d.category_id, level: d.level, description: d.description.trim(), access: d.access,
    weeks: d.weeks.trim() === '' ? null : num(d.weeks),
    days_per_week: d.days_per_week.trim() === '' ? '' : num(d.days_per_week),
    schedule: d.schedule.map((x) => scheduleDay(d.routines, x)),
    routines: d.routines.map((r) => ({
      id: r.isNew ? null : r.id, name: r.name, focus: r.focus.trim(), estimated_minutes: routineMinutes(r),
      exercises: r.exercises.map((e) => ({ exercise_id: e.exercise_id, sets: num(e.sets), reps: e.reps.trim(), rest_s: num(e.rest_s), notes: e.notes })),
    })),
  };
}

export function validateDraft(d: ProgramDraft): FieldErrors {
  return validateProgram(toInput(d));
}

export { fid };
export const addPickerId = (ri: number) => `prog-add-${ri}`;
/** The routine's "Add exercise" button, which shows the picker. */
export const addButtonId = (ri: number) => `prog-add-btn-${ri}`;
/** Where an error-summary link sends focus: the field, or the control that fixes the problem. */
export function errorTarget(path: string): string {
  const m = /^routines\[(\d+)\]\.exercises$/.exec(path);
  return m ? addPickerId(Number(m[1])) : fid(path);
}
