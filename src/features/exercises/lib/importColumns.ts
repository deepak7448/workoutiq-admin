/* The exercises CSV's columns, for the import dialog's help (API.md §19 "Exercises CSV"): the header must have every
   required column, in this order (id + the exercise's fields); the read-only columns the export adds are allowed and
   ignored. The server's template and export are the real source; this list is only the help text. */
import { tk } from '@/shared/copy';
import type { ImportColumn } from '@/shared/ui/ImportDialog';

const REQUIRED = ['id', 'name', 'slug', 'category', 'description', 'difficulty', 'exercise_type', 'equipment_ids', 'equipment_match',
  'unlisted_equipment', 'starting_position', 'movement_steps', 'breathing', 'common_mistakes', 'safety', 'recommended_sets',
  'recommended_reps', 'recommended_rest'] as const;

export const IMPORT_COLUMNS: ImportColumn[] = REQUIRED.map((name) => ({ name, hint: tk(`exercises.import.columns.${name}`) }));
export const READ_ONLY_COLUMNS = ['status', 'primary_muscles', 'secondary_muscles', 'image', 'video', 'updated'];
/** The server's limits (API.md §19). */
export const IMPORT_MAX_BYTES = 4 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 1000;
