/* The admin's own records: the canonical content plus the state only the admin has (draft/published, model
   versions, media slots). These are the shapes the API returns; the FastAPI admin endpoints return the same. */
import type {
  AdminUser, AppConfig, AuditEntry, Equipment, Exercise, ExerciseMuscle, FeaturedItem, Food, Id, Muscle,
  MuscleGroup, Program, Report, Routine, StaffRole, Subscriber,
} from './data';

export type ContentStatus = 'draft' | 'published';

export interface AdminExercise extends Exercise {
  status: ContentStatus;
  updated: string | null;
  updated_by: Id | null;
}

export interface AdminProgram extends Program { status: ContentStatus }

export type MediaKind = 'image' | 'video';
export type MediaStatus = 'pending' | 'ready' | 'failed';
/** One uploaded file of a media slot. Every upload is kept as a new version; `current` is the one shown. */
export interface MediaFileVersion { version: number; file_name: string; size_mb: number; uploaded: string; by: Id }
export interface MediaSlot {
  status: MediaStatus;
  /** The live file, when status is ready. */
  current: MediaFileVersion | null;
  /** Earlier files, newest first. */
  history: MediaFileVersion[];
}
export type ExerciseMedia = Record<MediaKind, MediaSlot>;

export type VersionStatus = 'current' | 'draft' | 'previous' | 'rolled_back';
/** A muscle that lost meshes in a draft and was accepted without them ("No mesh in this model" / "Publish without"). */
export interface NoMeshDecision { names: string[]; partial: boolean }
export interface ModelVersion {
  version: number;
  status: VersionStatus;
  placeholder: boolean;
  uploaded: string;
  by: Id | null;
  size_mb: number | null;
  file_name: string | null;
  /** This version's manifest: mesh names generated from the file's objects. Never typed. */
  mesh_names: string[];
  /** muscle id -> mesh names (each from mesh_names, each used once). */
  mapping: Record<Id, string[]>;
  noMesh: Record<Id, NoMeshDecision>;
}
export interface ModelState {
  versions: ModelVersion[];
  /** versions published before the live one, oldest first (roll back pops) */
  history: number[];
  /** The highest version number ever given out (deleted drafts included), so a number is never reused. */
  last_version?: number;
}

export interface Session { userId: Id; role: StaffRole; name: string; email: string }

/** Everything the demo store keeps (one JSON document in localStorage). */
export interface DbShape {
  seed: string;
  exercises: AdminExercise[];
  exm: ExerciseMuscle[];
  muscles: Muscle[];
  groups: MuscleGroup[];
  equipment: Equipment[];
  programs: AdminProgram[];
  custom: Routine[];
  foods: Food[];
  users: AdminUser[];
  reports: Report[];
  subscribers: Subscriber[];
  audit: AuditEntry[];
  featured: FeaturedItem[];
  config: AppConfig;
  media: Record<Id, ExerciseMedia>;
  /** The one 3D body (user decision 2026-12-15). */
  model: ModelState;
  seq: number;
}

export type { AdminUser, AppConfig, AuditEntry, FeaturedItem, Food, Muscle, MuscleGroup, Report, Subscriber, Equipment, ExerciseMuscle };
