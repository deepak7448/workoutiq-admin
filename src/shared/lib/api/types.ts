/* THE admin API contract. Screens depend on this interface only (via useApi()), never on the mock.
   Today it is implemented by the in-browser demo store (./mock); later an HTTP client for the FastAPI admin
   endpoints implements the same interface (see FEATURES.md "Replacing the mock"). Rules for both:
   - every call is async and may reject with ApiError (./errors): offline / server / forbidden / not_found /
     conflict / validation / unauthenticated / cancelled;
   - every mutation is authorised server-side against roles.matrix (the UI hiding a button is not security);
   - results are plain JSON copies; mutating them changes nothing;
   - messages are copy keys (Msg), never display strings. */
import type { FieldErrors, ExerciseInput, FoodInput, MappingInput, MuscleInput, ProgramInput, ExerciseUsage, FileFacts } from '@/shared/lib/domain/content';
import type { ManifestCheck, VersionDiff } from '@/shared/lib/domain/anatomy';
import type {
  AdminExercise, AdminProgram, AdminUser, AuditEntry, Equipment, ExerciseMedia, FeaturedItem, Food, MediaKind,
  ModelState, ModelVersion, Muscle, MuscleGroup, Report, Session, Subscriber,
} from '@/shared/types/admin';
import type {
  ClientNames, CoachLimits, FeaturedSlotId, Id, ImageSizes, LimitRanges, Limits, ManifestStructure, Plans, Uploads, ReportStatus, SeriesPoint, SubscriptionPlan, UploadLimits, UserStatus, WorkoutCategory,
} from '@/shared/types/data';
import type { Msg } from './errors';

export type { FieldErrors };

/** The editable config values (API.md §20 ConfigValues). */
export interface ConfigValues {
  coach_enabled: boolean;
  form_check_enabled: boolean;
  maintenance_message: string;
  min_app_version: string;
  client_names: ClientNames;
  limits: Limits;
  image_sizes: ImageSizes;
  plans: Plans;
  uploads: Uploads;
  coach: CoachLimits;
  /** User ids (lowercase with hyphens) whose store test purchases give Premium on the live server. */
  sandbox_purchase_accounts: string[];
}
/** GET /v1/admin/config and the PATCH answer (API.md §20): the values in force and the rules the form checks. */
export interface AdminConfig {
  values: ConfigValues;
  limits_ranges: LimitRanges;
  maintenance_message_max_chars: number;
  maintenance_message_forbidden_pattern: string;
  client_name_max_chars: number;
  client_name_pattern: string;
  min_app_version_pattern: string;
  sandbox_purchase_accounts_max: number;
}

export interface RequestOptions { signal?: AbortSignal }
export interface UploadOptions extends RequestOptions {
  onProgress?: (pct: number) => void;
  /** The transfer passed the slow threshold (show "Still working"). */
  onSlow?: () => void;
  /** Upload finished; the server is checking the file. */
  onChecking?: () => void;
}

/** A file to upload. `file` is the real File when the user picked one; `facts` are its name/type/size (and pixel
    size or length when known). `meshNames` is only set for the dev toolbar's simulated test files. */
export interface UploadInput { file?: File | Blob; facts: FileFacts; meshNames?: string[]; simulated?: boolean }

// ---- read models ------------------------------------------------------------------------------------------------
export interface Kpi { id: 'users' | 'active_this_week' | 'premium' | 'workouts_this_week'; value: number; week: boolean }
export interface DashboardData {
  sample: true;
  kpis: Kpi[];
  week: { start: string; end: string };
  series: { id: 'daily_active_users' | 'workouts_per_day'; points: SeriesPoint[] }[];
  recent: AuditRow[];
}
/** An audit entry with the display names the server knows (raw ids stay; the UI formats the line). `target_name` is
    null for targets the UI labels itself (config settings, the 3D body model). Reports carry their type + reporter. */
export interface AuditRow extends AuditEntry {
  who_name: string;
  target_name: string | null;
  report?: { type: Report['type']; reporter_name: string };
}
export type AdminMuscleGroup = MuscleGroup & { custom: boolean };

export interface Lookups {
  equipment: Equipment[];
  groups: MuscleGroup[];
  workoutCategories: WorkoutCategory[];
  exerciseCategories: string[];
  foodCategories: string[];
  dietTags: Food['diet_tags'];
  featuredSlots: { id: FeaturedSlotId; source: 'programs' | 'exercises' | 'foods' }[];
  uploadLimits: UploadLimits;
  /** Staff display names for audit lines and report assignees. */
  people: Record<Id, { name: string; role: AdminUser['role'] }>;
  today: string;
}
export interface MediaRow { exercise_id: Id; name: string; exercise_status: AdminExercise['status']; media: ExerciseMedia }
export interface ManifestView {
  version: number;
  status: ModelVersion['status'];
  /** Rows generated from the file's objects (structure info from the canonical manifest when known). */
  rows: { mesh_name: string; structure_id: Id | null; side: ManifestStructure['side'] | null; mapped_to: Id | null; layer?: ManifestStructure['layer'] | null }[];
}
export interface GlbUploadResult {
  ok: boolean;
  file: FileFacts;
  liveVersion: number;
  /** Set when a draft was created. */
  version?: number;
  checks: { type: CheckState; size: CheckState; unique: CheckState; compare: CheckState };
  wrongType?: boolean;
  tooBig?: boolean;
  duplicates?: string[];
  manifest?: ManifestCheck;
  diff?: VersionDiff;
  message?: Msg;
}
/** A user report with the names the server knows. `about` is the reported item (null for bugs and coach answers, whose
    sample records have no target). */
export interface ReportView extends Report {
  about: { type: string; id: Id; name: string } | null;
  reporter_name: string;
  assignee_name: string | null;
}
export type CheckState = 'ok' | 'bad' | 'na' | 'info';
export interface MuscleSummary { exercises: number; meshes: string[] }
export interface SubscriptionsData { sample: true; plans: SubscriptionPlan[]; premiumPrograms: { id: Id; name: string }[]; subscribers: (Subscriber & { display_name: string })[] }

// ---- the API -------------------------------------------------------------------------------------------------------
export interface AdminApi {
  auth: {
    /** Demo: a staff email + the demo password (prototype mock). Rejects validation (wrong / not staff / suspended). */
    signIn(email: string, password: string, o?: RequestOptions): Promise<Session>;
    signOut(): Promise<void>;
    /** Re-checks the stored session with the server (GET /auth/me): the account, its status and its role. Rejects
        unauthenticated when it no longer holds (the session then ends, see sessionEnd.ts). */
    verify(o?: RequestOptions): Promise<Session>;
    /** The current session, or null. Synchronous: read from storage. */
    session(): Session | null;
    /** Called after sign-in / sign-out (and session expiry). Returns unsubscribe. */
    subscribe(listener: () => void): () => void;
  };
  lookups(o?: RequestOptions): Promise<Lookups>;
  dashboard: { get(o?: RequestOptions): Promise<DashboardData> };
  audit: { list(o?: RequestOptions): Promise<AuditRow[]> };
  users: {
    list(o?: RequestOptions): Promise<AdminUser[]>;
    get(id: Id, o?: RequestOptions): Promise<AdminUser>;
    /** Suspend / restore. Not your own account. */
    setStatus(id: Id, status: UserStatus, o?: RequestOptions): Promise<AdminUser>;
    /** Admin only; app users only (staff can't be deleted); typedEmail must equal the email. */
    delete(id: Id, typedEmail: string, o?: RequestOptions): Promise<void>;
  };
  exercises: {
    list(o?: RequestOptions): Promise<AdminExercise[]>;
    get(id: Id, o?: RequestOptions): Promise<AdminExercise>;
    usage(id: Id, o?: RequestOptions): Promise<ExerciseUsage & { featured: FeaturedItem | null }>;
    /** New exercises start as drafts (name + category needed). */
    create(input: ExerciseInput, o?: RequestOptions): Promise<AdminExercise>;
    update(id: Id, input: ExerciseInput, o?: RequestOptions): Promise<AdminExercise>;
    /** Full validation + at least one primary muscle. */
    publish(id: Id, o?: RequestOptions): Promise<AdminExercise>;
    /** Blocked while a published program uses it or a live/scheduled featured slot points at it. */
    unpublish(id: Id, o?: RequestOptions): Promise<AdminExercise>;
    /** Blocked while any program, custom routine or live/scheduled featured slot uses it. */
    delete(id: Id, o?: RequestOptions): Promise<void>;
  };
  muscles: {
    list(o?: RequestOptions): Promise<Muscle[]>;
    get(id: Id, o?: RequestOptions): Promise<Muscle>;
    update(id: Id, input: MuscleInput, o?: RequestOptions): Promise<Muscle>;
    /** custom: created in the admin (the spec §6 groups the app ships with are not). */
    groups(o?: RequestOptions): Promise<AdminMuscleGroup[]>;
    createGroup(name: string, order: number, o?: RequestOptions): Promise<AdminMuscleGroup>;
    /** Any group can be renamed (unique name). */
    renameGroup(id: Id, name: string, o?: RequestOptions): Promise<AdminMuscleGroup>;
    /** Custom groups only, and only while no muscle is in them. Muscles themselves are never deleted: their ids are
        the shared contract with the 3D mesh names and the app. */
    deleteGroup(id: Id, o?: RequestOptions): Promise<void>;
    /** Per muscle: how many exercises map it, and its mesh names in the live male model (read only here). */
    summary(o?: RequestOptions): Promise<Record<Id, MuscleSummary>>;
  };
  mapping: {
    get(exerciseId: Id, o?: RequestOptions): Promise<MappingInput>;
    save(exerciseId: Id, input: MappingInput, o?: RequestOptions): Promise<MappingInput>;
    /** The exercises that map a muscle (either role), for Exercises ?muscle=. not_found for an unknown muscle. */
    exercisesFor(muscleId: Id, o?: RequestOptions): Promise<{ muscle: { id: Id; display_name: string }; exercise_ids: Id[] }>;
  };
  anatomy: {
    model(o?: RequestOptions): Promise<ModelState>;
    manifest(version: number, o?: RequestOptions): Promise<ManifestView>;
    diff(version: number, mapping?: Record<Id, string[]>, o?: RequestOptions): Promise<VersionDiff>;
    /** Type + size first; then transfer (progress); then the file's own manifest: duplicates block, otherwise a draft. */
    uploadGlb(input: UploadInput, o?: UploadOptions): Promise<GlbUploadResult>;
    /** Every name must come from that version's manifest and be used once. Draft, or live while no draft exists. */
    saveMeshMapping(version: number, mapping: Record<Id, string[]>, o?: RequestOptions): Promise<ModelVersion>;
    /** Accept a lost mesh for a muscle in a draft ("No mesh in this model" / "Publish without {mesh}"). */
    acceptLoss(version: number, muscleId: Id, o?: RequestOptions): Promise<ModelVersion>;
    /** Blocked while a muscle that loses a mesh has no decision. */
    publish(version: number, o?: RequestOptions): Promise<ModelState>;
    rollback(o?: RequestOptions): Promise<ModelState>;
    deleteDraft(version: number, o?: RequestOptions): Promise<ModelState>;
  };
  media: {
    list(o?: RequestOptions): Promise<MediaRow[]>;
    get(exerciseId: Id, o?: RequestOptions): Promise<MediaRow>;
    /** Validation (type, size, pixels, length) before transfer; a failed check marks the slot failed. */
    upload(exerciseId: Id, kind: MediaKind, input: UploadInput, o?: UploadOptions): Promise<MediaRow>;
    /** The slot goes back to Media pending (earlier files stay in its history). */
    remove(exerciseId: Id, kind: MediaKind, o?: RequestOptions): Promise<MediaRow>;
  };
  programs: {
    list(o?: RequestOptions): Promise<AdminProgram[]>;
    get(id: Id, o?: RequestOptions): Promise<AdminProgram>;
    create(input: ProgramInput, o?: RequestOptions): Promise<AdminProgram>;
    update(id: Id, input: ProgramInput, o?: RequestOptions): Promise<AdminProgram>;
    /** Blocked while any exercise in it is a draft. */
    publish(id: Id, o?: RequestOptions): Promise<AdminProgram>;
    /** Published -> draft. Blocked while a live or scheduled featured slot points at it. */
    unpublish(id: Id, o?: RequestOptions): Promise<AdminProgram>;
    /** Blocked while a live or scheduled featured slot points at it. */
    delete(id: Id, o?: RequestOptions): Promise<void>;
  };
  foods: {
    list(o?: RequestOptions): Promise<Food[]>;
    get(id: Id, o?: RequestOptions): Promise<Food>;
    create(input: FoodInput, o?: RequestOptions): Promise<Food>;
    update(id: Id, input: FoodInput, o?: RequestOptions): Promise<Food>;
    /** Blocked while featured (live or scheduled). */
    delete(id: Id, o?: RequestOptions): Promise<void>;
  };
  featured: {
    list(o?: RequestOptions): Promise<FeaturedItem[]>;
    /** No overlap in a slot; drafts can't be featured. */
    create(input: Omit<FeaturedItem, 'id'>, o?: RequestOptions): Promise<FeaturedItem>;
    update(id: Id, input: Omit<FeaturedItem, 'id'>, o?: RequestOptions): Promise<FeaturedItem>;
    remove(id: Id, o?: RequestOptions): Promise<FeaturedItem>;
    /** Undo of remove: puts the same entry back if its dates are still free (else conflict toast.undo_clash). */
    restore(item: FeaturedItem, o?: RequestOptions): Promise<FeaturedItem>;
  };
  reports: {
    list(o?: RequestOptions): Promise<ReportView[]>;
    get(id: Id, o?: RequestOptions): Promise<ReportView>;
    /** Resolving needs a note. Start review assigns it to you when unassigned. */
    setStatus(id: Id, status: ReportStatus, note: string, o?: RequestOptions): Promise<ReportView>;
    saveNote(id: Id, note: string, o?: RequestOptions): Promise<ReportView>;
  };
  subscriptions: { get(o?: RequestOptions): Promise<SubscriptionsData> };
  config: {
    get(o?: RequestOptions): Promise<AdminConfig>;
    /** One setting per call, with the key's whole value; each change is written to the audit log. */
    set<K extends keyof ConfigValues>(key: K, value: ConfigValues[K], o?: RequestOptions): Promise<AdminConfig>;
  };
}
