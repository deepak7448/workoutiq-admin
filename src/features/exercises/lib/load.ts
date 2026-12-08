/* What the exercise edit screen loads, in one request round (all in parallel, all cancellable). */
import type { AdminApi } from '@/shared/lib/api';
import type { Lookups, MediaRow } from '@/shared/lib/api/types';
import type { ExerciseUsage } from '@/shared/lib/domain/content';
import type { AdminExercise, FeaturedItem } from '@/shared/types/admin';
import type { Id } from '@/shared/types/data';

export interface ExerciseDetail {
  lookups: Lookups;
  /** null on the New exercise screen. */
  exercise: AdminExercise | null;
  /** Display names of the primary muscles (Muscle mapping). */
  primaryNames: string[];
  media: MediaRow['media'] | null;
  usage: (ExerciseUsage & { featured: FeaturedItem | null }) | null;
}

export async function loadExercise(api: AdminApi, id: Id | null, signal: AbortSignal): Promise<ExerciseDetail> {
  if (!id) {
    const lookups = await api.lookups({ signal });
    return { lookups, exercise: null, primaryNames: [], media: null, usage: null };
  }
  const o = { signal };
  const [lookups, exercise, mapping, muscles, media, usage] = await Promise.all([
    api.lookups(o), api.exercises.get(id, o), api.mapping.get(id, o), api.muscles.list(o), api.media.get(id, o), api.exercises.usage(id, o),
  ]);
  const names = new Map(muscles.map((m) => [m.id, m.display_name]));
  return { lookups, exercise, primaryNames: mapping.primary.map((m) => names.get(m) ?? m), media: media.media, usage };
}
