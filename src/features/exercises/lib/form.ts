/* Exercise form helpers: field order (error summary + first invalid field), element ids, and validation turned into
   display text. Pure. */
import { fieldTexts } from '@/shared/lib/api/msg';
import { validateExercise, type ExerciseInput } from '@/shared/lib/domain/content';
import { fieldId } from '@/shared/lib/fieldPaths';
import type { Id } from '@/shared/types/data';

/** Form order, so the summary lists errors top to bottom. */
const ORDER = ['name', 'slug', 'category', 'difficulty', 'exercise_type', 'description', 'equipment_ids', 'starting_position',
  'movement_steps', 'breathing', 'safety', 'recommended_sets', 'recommended_reps', 'recommended_rest'];

const rank = (path: string) => {
  const [, head, idx] = /^(\w+)(?:\[(\d+)\])?/.exec(path) ?? [];
  const i = ORDER.indexOf(head);
  return (i < 0 ? ORDER.length : i) * 1000 + (idx ? Number(idx) + 1 : 0);
};

export function sortedErrors(errors: Record<string, string>) {
  return Object.keys(errors).sort((a, b) => rank(a) - rank(b)).map((field) => ({ field, target: fieldId(field), text: errors[field] }));
}

/** Client check before a save (the API checks again, including names already taken). */
export const checkExercise = (d: ExerciseInput, selfId: Id | null, full: boolean) => fieldTexts(validateExercise(d, [], selfId, full));
