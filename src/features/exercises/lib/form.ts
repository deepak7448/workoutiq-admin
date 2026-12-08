/* Exercise form helpers: field order (error summary + first invalid field), element ids, and validation turned into
   display text. Pure. */
import { fieldTexts } from '@/shared/lib/api/msg';
import { validateExercise, type ExerciseInput } from '@/shared/lib/domain/content';
import type { Id } from '@/shared/types/data';

/** Form order, so the summary lists errors top to bottom. */
const ORDER = ['name', 'slug', 'category', 'difficulty', 'exercise_type', 'description', 'equipment_ids', 'starting_position',
  'movement_steps', 'breathing', 'safety', 'recommended_sets', 'recommended_reps', 'recommended_rest'];

/** Element id for a field path ('movement_steps.2' -> 'f-movement_steps-2'). */
export const fieldId = (path: string) => `f-${path.replace(/\./g, '-')}`;

const rank = (path: string) => {
  const [head, idx] = path.split('.');
  const i = ORDER.indexOf(head);
  return (i < 0 ? ORDER.length : i) * 1000 + (idx ? Number(idx) + 1 : 0);
};

export function sortedErrors(errors: Record<string, string>) {
  return Object.keys(errors).sort((a, b) => rank(a) - rank(b)).map((field) => ({ field, target: fieldId(field), text: errors[field] }));
}

/** Client check before a save (the API checks again, including names already taken). */
export const checkExercise = (d: ExerciseInput, selfId: Id | null, full: boolean) => fieldTexts(validateExercise(d, [], selfId, full));

/** Item errors of a list field ('safety.1' -> {1: text}). */
export function itemErrors(errors: Record<string, string>, name: string): Record<number, string> {
  const out: Record<number, string> = {};
  for (const [k, v] of Object.entries(errors)) if (k.startsWith(`${name}.`)) out[Number(k.slice(name.length + 1))] = v;
  return out;
}
