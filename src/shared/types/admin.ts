/* The admin's own records: the canonical content plus the state only the admin has (draft/published, model
   media slots). These are the shapes the FastAPI admin endpoints return (API.md §19). */
import type {
  AdminUser, AuditEntry, Equipment, Exercise, ExerciseMuscle, FeaturedItem, Food, Id, Muscle,
  MuscleGroup, Program, Report, StaffRole, Subscriber,
} from './data';

export type ContentStatus = 'draft' | 'published';

export interface AdminExercise extends Exercise {
  /** Each slot's status (the list's Media column); the files themselves come from media.get. */
  media: Record<MediaKind, { status: MediaStatus }>;
  status: ContentStatus;
  updated: string | null;
  updated_by: Id | null;
}

export interface AdminProgram extends Program { status: ContentStatus }

export type MediaKind = 'image' | 'video';
export type MediaStatus = 'pending' | 'ready' | 'failed';
/** One uploaded file of a media slot. Every upload is kept as a new version; `current` is the one shown. `file_name`
    is the server's (`flat_bench_press_image_v2.webp`), never the picked file's; `by` is null once the uploader's
    account is deleted. */
export interface MediaFileVersion { version: number; file_name: string; size_mb: number; uploaded: string; by: Id | null }
export interface MediaSlot {
  status: MediaStatus;
  /** The live file, when status is ready. */
  current: MediaFileVersion | null;
  /** Earlier files, newest first. */
  history: MediaFileVersion[];
}
export type ExerciseMedia = Record<MediaKind, MediaSlot>;

export interface Session { userId: Id; role: StaffRole; name: string; email: string }

export type { AdminUser, AuditEntry, FeaturedItem, Food, Muscle, MuscleGroup, Report, Subscriber, Equipment, ExerciseMuscle };
