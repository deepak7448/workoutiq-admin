/* Option lists and labels for the exercise screens (labels from copy; categories and levels are ids shown with
   human()). Pure: no React. */
import { t } from '@/shared/copy';
import { DIFFICULTIES, EXERCISE_TYPES } from '@/shared/lib/domain/content';
import { human } from '@/shared/lib/format';
import type { Lookups, MediaRow } from '@/shared/lib/api/types';
import type { AdminExercise } from '@/shared/types/admin';
import type { Option } from '@/shared/ui/Field';

export const categoryOptions = (l: Lookups): Option[] => l.exerciseCategories.map((c) => ({ value: c, label: human(c) }));
export const equipmentOptions = (l: Lookups): Option[] => l.equipment.map((q) => ({ value: q.id, label: q.display_name }));
export const difficultyOptions = (): Option[] => DIFFICULTIES.map((v) => ({ value: v, label: human(v) }));
export const typeOptions = (): Option[] => EXERCISE_TYPES.map((v) => ({ value: v, label: human(v) }));
export const statusOptions = (): Option[] => [
  { value: 'draft', label: t('exercises.status_draft') },
  { value: 'published', label: t('exercises.status_published') },
];

/** "Media pending" / "1 of 2 ready" / "Ready" from the two slots. */
export function mediaSummary(m: MediaRow['media'] | undefined): string {
  if (!m) return t('media.status_pending');
  const n = (m.image.status === 'ready' ? 1 : 0) + (m.video.status === 'ready' ? 1 : 0);
  return n === 0 ? t('media.status_pending') : n === 2 ? t('media.status_ready') : t('media.media_partial', { n });
}

export interface ExerciseFilters { q: string; category: string; equipment: string; difficulty: string; status: string }
export const NO_FILTERS: ExerciseFilters = { q: '', category: '', equipment: '', difficulty: '', status: '' };
export const hasFilters = (f: ExerciseFilters) => Object.values(f).some(Boolean);

export function filterExercises(rows: AdminExercise[], f: ExerciseFilters): AdminExercise[] {
  const q = f.q.trim().toLowerCase();
  return rows.filter((e) => (!q || e.name.toLowerCase().includes(q))
    && (!f.category || e.category === f.category)
    && (!f.equipment || e.equipment_ids.includes(f.equipment))
    && (!f.difficulty || e.difficulty === f.difficulty)
    && (!f.status || e.status === f.status));
}
