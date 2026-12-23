/* TEST-ONLY. Server-side rules the fake backend needs that the app itself never runs (the real server owns them). */
import { slugify, type ExerciseUsage, type MappingInput } from '@/shared/lib/domain/content';
import type { AdminProgram } from '@/shared/types/admin';
import type { ExerciseMuscle, FeaturedItem, Id, Routine } from '@/shared/types/data';

/** A new id from a name: slug with underscores, made unique against `taken`. */
export function newId(name: string, taken: (id: string) => boolean, fallback: string): string {
  const base = slugify(name).replace(/-/g, '_') || fallback;
  let id = base;
  let n = 2;
  while (taken(id)) id = `${base}_${n++}`;
  return id;
}

/** What uses an exercise (API.md §19 exercises.usage). */
export function exerciseUsage(id: Id, programs: AdminProgram[], custom: Routine[], featured: FeaturedItem | null): ExerciseUsage {
  const ps: ExerciseUsage['programs'] = [];
  for (const p of programs) {
    const rs = p.routines.filter((r) => r.exercises.some((e) => e.exercise_id === id)).map((r) => r.name);
    if (rs.length) ps.push({ id: p.id, name: p.name, status: p.status, routines: rs });
  }
  const cs = custom.filter((r) => r.exercises.some((e) => e.exercise_id === id)).length;
  return { programs: ps, custom: cs, any: ps.length + cs > 0, featured };
}

/** An exercise's mapping from the exercise_muscles rows. */
export const mappingOf = (exm: ExerciseMuscle[], exerciseId: Id): MappingInput => ({
  primary: exm.filter((m) => m.exercise_id === exerciseId && m.role === 'primary').map((m) => m.muscle_id),
  secondary: exm.filter((m) => m.exercise_id === exerciseId && m.role === 'secondary').map((m) => m.muscle_id),
});
