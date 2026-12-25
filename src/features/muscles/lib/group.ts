/* Muscle group helpers (pure). */
import type { MuscleGroup } from '@/shared/types/admin';

/** Group options for selects, in list order. */
export const groupOptions = (groups: MuscleGroup[]) => [...groups].sort((a, b) => a.order - b.order).map((g) => ({ value: g.id, label: g.display_name }));
