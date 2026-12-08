/* Muscles split by group, in group order (one pass: bucket by group id, then read the buckets in order). */
import type { Muscle, MuscleGroup } from '@/shared/types/admin';

export function groupMuscles(muscles: Muscle[], groupsInOrder: MuscleGroup[]): { group: MuscleGroup; muscles: Muscle[] }[] {
  const buckets = new Map<string, Muscle[]>();
  for (const m of muscles) {
    const b = buckets.get(m.group);
    if (b) b.push(m);
    else buckets.set(m.group, [m]);
  }
  return groupsInOrder.flatMap((g) => {
    const ms = buckets.get(g.id);
    return ms ? [{ group: g, muscles: ms }] : [];
  });
}

/** Group options for selects, in list order. */
export const groupOptions = (groups: MuscleGroup[]) => [...groups].sort((a, b) => a.order - b.order).map((g) => ({ value: g.id, label: g.display_name }));
