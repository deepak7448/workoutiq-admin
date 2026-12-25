/* THE admin API contract. Screens depend on this interface only (via getApi()), implemented by the FastAPI client
   (./http, API.md §19). Rules:
   - every call is async and may reject with ApiError (./errors): offline / server / forbidden / not_found /
     conflict / validation / unauthenticated / cancelled;
   - every mutation is authorised server-side against roles.matrix (the UI hiding a button is not security);
   - results are plain JSON copies; mutating them changes nothing;
   - messages are copy keys (Msg), never display strings. */
import type { FieldErrors, ExerciseInput, FoodInput, MappingInput, MuscleInput, ProgramInput, ExerciseUsage, FileFacts } from '@/shared/lib/domain/content';
import type {
  AdminExercise, AdminProgram, AdminUser, AuditEntry, Equipment, ExerciseMedia, FeaturedItem, Food, MediaKind, MediaStatus,
  Muscle, MuscleGroup, Report, Session, Subscriber,
} from '@/shared/types/admin';
import type {
  ClientNames, CoachLimits, FeaturedSlotId, GrievanceContact, Id, ImageSizes, LimitRanges, Limits, OwnItems, Plan, Plans, Retention, Uploads,
  ReportStatus, ReportType, SeriesPoint, SubscriptionPlan, UploadLimits, UserRole, UserStatus, WorkoutCategory,
} from '@/shared/types/data';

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
  retention: Retention;
  own_items: OwnItems;
  /** null until set; can't be cleared once set. */
  grievance_contact: GrievanceContact | null;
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
/** One page of a list (API.md §19): follow next_cursor for more; total counts every matching row. */
export interface Page<T> { items: T[]; next_cursor: string | null; total: number }
export type SortOrder = 'asc' | 'desc';
/** One request for a server-paged list (API.md §19 "Lists"): the server filters, searches, sorts and pages. A cursor
    is only good for the exact filters / q / sort / order it came from. '' in a filter means "any". */
export interface ListQuery<F = object, S extends string = never> extends RequestOptions {
  filters?: F;
  q?: string;
  sort?: S;
  order?: SortOrder;
  cursor?: string | null;
  limit?: number;
}

// Each list's filters and sort keys, exactly the server's (API.md §19 "Lists").
/** Last seen within 7 / 30 days, more than 30 days ago (never included, as the server), or never. */
export type LastActive = '7d' | '30d' | 'over_30d' | 'never';
export interface UserFilters { plan?: Plan | ''; status?: UserStatus | ''; role?: UserRole | ''; last_active?: LastActive | '' }
export type UserSort = 'joined' | 'name' | 'email' | 'plan' | 'status' | 'role' | 'last_active' | 'workouts';
export type AuditSort = 'when' | 'who' | 'role';
export interface ReportFilters { status?: ReportStatus | ''; type?: ReportType | '' }
export type ReportSort = 'created' | 'type' | 'about' | 'status' | 'assigned';
export type SubscriberSort = 'started' | 'user' | 'product' | 'store' | 'renews' | 'status';
export interface ExerciseFilters { category?: string; equipment?: string; difficulty?: string; status?: string; muscle?: string }
export type ExerciseSort = 'name' | 'category' | 'difficulty' | 'status' | 'updated';
export interface MuscleFilters { group?: string }
export interface MediaFilters { status?: MediaStatus | '' }
export type MediaSort = 'name' | 'image' | 'video';
export interface ProgramFilters { level?: string; access?: string; status?: string }
export type ProgramSort = 'name' | 'days' | 'level' | 'access' | 'routines' | 'status';
export interface FoodFilters { category?: string; diet?: string }
export type FoodSort = 'name' | 'category' | 'kcal' | 'protein' | 'carbs' | 'fat';
export interface UploadOptions extends RequestOptions {
  onProgress?: (pct: number) => void;
  /** The transfer passed the slow threshold (show "Still working"). */
  onSlow?: () => void;
  /** Upload finished; the server is checking the file. */
  onChecking?: () => void;
}

/** A file to upload: the picked file and its name/type/size (and pixel size or length when known). */
export interface UploadInput { file: File | Blob; facts: FileFacts }

// ---- read models ------------------------------------------------------------------------------------------------
export interface Kpi { id: 'users' | 'active_this_week' | 'premium' | 'workouts_this_week'; value: number; week: boolean }
export interface DashboardData {
  /** true when the numbers are sample data (the page then says so); the server sends false. */
  sample: boolean;
  kpis: Kpi[];
  week: { start: string; end: string };
  series: { id: 'daily_active_users' | 'workouts_per_day'; points: SeriesPoint[] }[];
  recent: AuditRow[];
}
/** An audit entry with the display names the server knows (raw ids stay; the UI formats the line). Audit rows never
    name an app user: `target_name` is null for users, reports and config settings; `who_name` is null for system
    actions and staff who set no name. Reports carry their type only. */
export interface AuditRow extends AuditEntry {
  who_name: string | null;
  target_name: string | null;
  report?: { type: Report['type'] } | null;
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
  /** Staff display names for audit lines and report assignees (null: set no name; never shown as an email). */
  people: Record<Id, { name: string | null; role: AdminUser['role'] }>;
  today: string;
}
export interface MediaRow { exercise_id: Id; name: string; exercise_status: AdminExercise['status']; media: ExerciseMedia }
/** A user report with the names the server knows. `about` is the reported item (null for bugs and coach answers).
    `reporter_name` is null once the reporter closed the account. */
export interface ReportView extends Report {
  about: { type: string; id: Id; name: string } | null;
  reporter_name: string | null;
  assignee_name: string | null;
}
/** How many exercises map a muscle. Its mesh names come from the bundled 3D body (shared/anatomy/body.ts, D-22). */
export interface MuscleSummary { exercises: number }
export interface SubscriptionsData {
  sample: boolean;
  plans: SubscriptionPlan[];
  premiumPrograms: { id: Id; name: string }[];
  /** One page of subscribers (sort, order and cursor of subscriptions.get). */
  subscribers: Page<Subscriber>;
}

// ---- the API -------------------------------------------------------------------------------------------------------
export interface AdminApi {
  auth: {
    /** A staff email + password, through NextAuth. Rejects validation (wrong / not staff / suspended). */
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
  audit: { list(o?: ListQuery<object, AuditSort>): Promise<Page<AuditRow>> };
  users: {
    list(o?: ListQuery<UserFilters, UserSort>): Promise<Page<AdminUser>>;
    get(id: Id, o?: RequestOptions): Promise<AdminUser>;
    /** Suspend / restore. Not your own account. */
    setStatus(id: Id, status: UserStatus, o?: RequestOptions): Promise<AdminUser>;
    /** Admin only; app users only (staff can't be deleted); typedEmail must equal the email. */
    delete(id: Id, typedEmail: string, o?: RequestOptions): Promise<void>;
  };
  exercises: {
    list(o?: ListQuery<ExerciseFilters, ExerciseSort>): Promise<Page<AdminExercise>>;
    /** Every exercise (pickers): all pages of the list. */
    all(o?: RequestOptions): Promise<AdminExercise[]>;
    get(id: Id, o?: RequestOptions): Promise<AdminExercise>;
    usage(id: Id, o?: RequestOptions): Promise<ExerciseUsage>;
    /** New exercises start as drafts (name, category, difficulty and type needed). */
    create(input: ExerciseInput, o?: RequestOptions): Promise<AdminExercise>;
    update(id: Id, input: ExerciseInput, o?: RequestOptions): Promise<AdminExercise>;
    /** Full validation + at least one primary muscle. */
    publish(id: Id, o?: RequestOptions): Promise<AdminExercise>;
    /** Blocked while a published program uses it or a live/scheduled featured slot points at it. */
    unpublish(id: Id, o?: RequestOptions): Promise<AdminExercise>;
    /** Blocked while any program, custom routine or live/scheduled featured slot uses it; else archived (its name and
        slug are never given out again). */
    delete(id: Id, o?: RequestOptions): Promise<void>;
  };
  muscles: {
    /** Id order (the server has no other sort). */
    list(o?: ListQuery<MuscleFilters>): Promise<Page<Muscle>>;
    /** Every muscle (pickers, the 3D body, group counts): all pages of the list. */
    all(o?: RequestOptions): Promise<Muscle[]>;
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
    /** Per muscle: how many exercises map it. */
    summary(o?: RequestOptions): Promise<Record<Id, MuscleSummary>>;
  };
  mapping: {
    get(exerciseId: Id, o?: RequestOptions): Promise<MappingInput>;
    save(exerciseId: Id, input: MappingInput, o?: RequestOptions): Promise<MappingInput>;
    /** The exercises that map a muscle (either role), for Exercises ?muscle=. not_found for an unknown muscle. */
    exercisesFor(muscleId: Id, o?: RequestOptions): Promise<{ muscle: { id: Id; display_name: string }; exercise_ids: Id[] }>;
  };
  media: {
    list(o?: ListQuery<MediaFilters, MediaSort>): Promise<Page<MediaRow>>;
    get(exerciseId: Id, o?: RequestOptions): Promise<MediaRow>;
    /** Validation (type, size, pixels, length) before transfer; the server checks again. An image is one request; a
        video goes start -> PUT to storage -> complete -> poll (API.md §19). A refused file marks an empty slot failed. */
    upload(exerciseId: Id, kind: MediaKind, input: UploadInput, o?: UploadOptions): Promise<MediaRow>;
    /** The slot goes back to Media pending (earlier files stay in its history). */
    remove(exerciseId: Id, kind: MediaKind, o?: RequestOptions): Promise<MediaRow>;
  };
  programs: {
    list(o?: ListQuery<ProgramFilters, ProgramSort>): Promise<Page<AdminProgram>>;
    /** Every program (the featured picker). */
    all(o?: RequestOptions): Promise<AdminProgram[]>;
    get(id: Id, o?: RequestOptions): Promise<AdminProgram>;
    create(input: ProgramInput, o?: RequestOptions): Promise<AdminProgram>;
    update(id: Id, input: ProgramInput, o?: RequestOptions): Promise<AdminProgram>;
    /** Blocked while any exercise in it is a draft. */
    publish(id: Id, o?: RequestOptions): Promise<AdminProgram>;
    /** Published -> draft. Blocked while a live or scheduled featured slot points at it. */
    unpublish(id: Id, o?: RequestOptions): Promise<AdminProgram>;
    /** Blocked while a live or scheduled featured slot points at it; else archived. */
    delete(id: Id, o?: RequestOptions): Promise<void>;
  };
  foods: {
    list(o?: ListQuery<FoodFilters, FoodSort>): Promise<Page<Food>>;
    /** Every food (the featured picker, the name check). */
    all(o?: RequestOptions): Promise<Food[]>;
    get(id: Id, o?: RequestOptions): Promise<Food>;
    create(input: FoodInput, o?: RequestOptions): Promise<Food>;
    update(id: Id, input: FoodInput, o?: RequestOptions): Promise<Food>;
    /** Blocked while featured (live or scheduled) or a logged serving uses a portion; else archived. */
    delete(id: Id, o?: RequestOptions): Promise<void>;
  };
  featured: {
    /** Every entry, by slot (a short list; the schedule dialog checks overlaps against all of them). */
    all(o?: RequestOptions): Promise<FeaturedItem[]>;
    /** No overlap in a slot; drafts can't be featured. */
    create(input: Omit<FeaturedItem, 'id'>, o?: RequestOptions): Promise<FeaturedItem>;
    update(id: Id, input: Omit<FeaturedItem, 'id'>, o?: RequestOptions): Promise<FeaturedItem>;
    remove(id: Id, o?: RequestOptions): Promise<FeaturedItem>;
    /** Undo of remove: puts the same entry back if its dates are still free (else conflict toast.undo_clash). */
    restore(item: FeaturedItem, o?: RequestOptions): Promise<FeaturedItem>;
  };
  reports: {
    list(o?: ListQuery<ReportFilters, ReportSort>): Promise<Page<ReportView>>;
    get(id: Id, o?: RequestOptions): Promise<ReportView>;
    /** Resolving needs a note. Start review assigns it to you when unassigned. */
    setStatus(id: Id, status: ReportStatus, note: string, o?: RequestOptions): Promise<ReportView>;
    saveNote(id: Id, note: string, o?: RequestOptions): Promise<ReportView>;
  };
  subscriptions: { get(o?: ListQuery<object, SubscriberSort>): Promise<SubscriptionsData> };
  config: {
    get(o?: RequestOptions): Promise<AdminConfig>;
    /** One setting per call, with the key's whole value; each change is written to the audit log. */
    set<K extends keyof ConfigValues>(key: K, value: ConfigValues[K], o?: RequestOptions): Promise<AdminConfig>;
  };
}
