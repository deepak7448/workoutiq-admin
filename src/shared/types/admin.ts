/* The admin's own records: the canonical content plus the state only the admin has (draft/published, model
   media slots). These are the shapes the FastAPI admin endpoints return (API.md §19). */
import type {
  AdminUser, AuditEntry, Equipment, Exercise, ExerciseMuscle, FeaturedItem, Food, Id, Muscle as MuscleRecord,
  MuscleGroup, Program, Report, Routine, RoutineExercise, StaffRole, Subscriber,
} from './data';

export type ContentStatus = 'draft' | 'published';

export interface AdminExercise extends Exercise {
  /** Each slot's status (the list's Media column); the files themselves come from media.get. */
  media: Record<MediaKind, { status: MediaStatus }>;
  status: ContentStatus;
  updated: string | null;
  updated_by: Id | null;
}

/** `updated_at`: the muscle's last change (ISO, IST). */
export interface Muscle extends MuscleRecord { updated_at: string }

/** A routine row as the admin reads it: with the exercise's name and status, so the editor names every saved row
    (the server's AdminRoutineExercise; a save sends ids only). */
export interface AdminRoutineExercise extends RoutineExercise { name: string; status: ContentStatus }
export interface AdminRoutine extends Omit<Routine, 'exercises'> { exercises: AdminRoutineExercise[] }
export interface AdminProgram extends Omit<Program, 'routines'> { status: ContentStatus; routines: AdminRoutine[] }

export type MediaKind = 'image' | 'video';
/** GET /admin/media/summary: the exercises the media list shows, and how many have a ready image / video. */
export interface MediaSummary { total: number; images_ready: number; videos_ready: number }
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
  /** Presigned GET URL for the live file on the detail view, when ready. */
  preview_url?: string | null;
}
export type ExerciseMedia = Record<MediaKind, MediaSlot>;

export interface Session { userId: Id; role: StaffRole; name: string; email: string }

export type { AdminUser, AuditEntry, FeaturedItem, Food, MuscleGroup, Report, Subscriber, Equipment, ExerciseMuscle };
