/* Types for the canonical workoutIQ data (fitzone-design/data/*.json, synced into src/data by `npm run sync`).
   They describe the JSON as it is; the admin's own state (status, versions, media slots) lives in ./admin.ts. */

export type Id = string;

// ---- content ---------------------------------------------------------------------------------------------
export type Difficulty = 'beginner' | 'intermediate' | 'advanced';
export type ExerciseType = 'compound' | 'isolation' | 'stretching' | 'cardio';

export interface Exercise {
  id: Id;
  name: string;
  slug: string;
  category: string;
  description: string;
  difficulty: Difficulty;
  exercise_type: ExerciseType;
  equipment_ids: Id[];
  equipment_match: 'all' | 'any';
  unlisted_equipment: string | null;
  starting_position: string;
  movement_steps: string[];
  breathing: string;
  common_mistakes: string[];
  safety: string[];
  recommended_sets: string;
  recommended_reps: string;
  recommended_rest: string;
  thumbnail: string | null;
  media: unknown;
  media_status: string;
}

export interface Equipment { id: Id; display_name: string }
export interface MuscleGroup { id: Id; display_name: string; order: number }

export type MuscleLayer = 'superficial' | 'deep';
export type BodyView = 'front' | 'back' | 'left' | 'right';

export interface Muscle {
  id: Id;
  display_name: string;
  common_name: string;
  group: Id;
  location: string;
  primary_function: string;
  /** null when saved empty (or never set). */
  secondary_function: string | null;
  related: Id[];
  layer: MuscleLayer;
  views: BodyView[];
}

export type MappingRole = 'primary' | 'secondary';
export interface ExerciseMuscle { exercise_id: Id; muscle_id: Id; role: MappingRole }

export interface RoutineExercise { exercise_id: Id; sets: number; reps: string; rest_s: number; notes: string | null }
export interface Routine { id: Id; name: string; focus: string; estimated_minutes: number; exercises: RoutineExercise[] }
export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export interface ScheduleDay { day: Weekday; routine_id: Id | null }
export type Access = 'free' | 'premium';

export interface Program {
  id: Id;
  name: string;
  category_id: Id;
  level: Difficulty;
  weeks: number | null;
  days_per_week: number;
  access: Access;
  description: string;
  schedule: ScheduleDay[];
  routines: Routine[];
}

export interface WorkoutCategory { id: Id; name: string; description: string; level: string; days_per_week: number; equipment_note: string }

export interface Portion { id: Id; label: string; grams: number; approx?: boolean; basis?: string; flag?: string }
export type DietTag = 'veg' | 'vegan' | 'egg' | 'non_veg';
export interface Food {
  id: Id;
  display_name: string;
  diet_tags: DietTag[];
  category: string;
  state: string;
  per_100g: { kcal: number; protein_g: number; carbs_g: number; fat_g: number };
  portions: Portion[];
  estimate: boolean;
  source: string;
  note?: string | null;
  flag?: string | null;
}

/** A plan in subscription.json (the phone's copy: names and example prices). */
/** A store product of a plan (API.md §15): the stores own the prices, so the server sends none. */
export interface StoreProduct { key: string; period: 'month' | 'year'; play_product_id: string | null; app_store_product_id: string | null }
/** The server's paid plan (API.md §20 SubscriptionPlan). */
export interface SubscriptionPlan { id: 'premium'; products: StoreProduct[] }

// ---- anatomy manifest --------------------------------------------------------------------------------------
export type Side = 'left' | 'right';
export interface ManifestStructure {
  structure_id: Id;
  mesh_name: string;
  display_name: string;
  category: string;
  model_id: Id;
  side: Side;
  layer: MuscleLayer;
}
export interface ManifestModel {
  model_id: Id;
  display_name: string;
  body: string;
  format: string;
  format_note: string;
  version: number;
  status: string;
  placeholder: boolean;
  generated_at: string;
  generator: string;
  scene_object_count: number;
  structure_count: number;
  muscle_count: number;
  structures: ManifestStructure[];
  unmapped_muscles: Id[];
}
export interface UploadFixture {
  fixture_id: 'valid' | 'missing_meshes' | 'unknown_meshes' | 'duplicates' | 'renamed_meshes';
  label: string;
  file_name: string;
  derived_from: Id;
  rule: string;
  mesh_count: number;
  mesh_names: string[];
}
export interface AnatomyManifestFile {
  models: ManifestModel[];
  upload_fixtures: { note: string; fixtures: UploadFixture[] };
  [k: string]: unknown;
}

// ---- admin records ---------------------------------------------------------------------------------------------
export type StaffRole = 'admin' | 'content_editor' | 'support';
export type UserRole = 'user' | StaffRole;
export type Plan = 'free' | 'premium';
export type UserStatus = 'active' | 'suspended';

export interface AdminUser {
  id: Id;
  display_name: string;
  email: string;
  plan: Plan;
  status: UserStatus;
  joined: string;
  /** null for someone never active. */
  last_active: string | null;
  workouts_logged: number;
  role: UserRole;
}

export type ReportType = 'content_error' | 'bug' | 'coach_answer';
export type ReportStatus = 'open' | 'in_review' | 'resolved';
export interface Report {
  id: Id;
  type: ReportType;
  status: ReportStatus;
  created: string;
  /** null once the reporter closed the account. */
  reporter_id: Id | null;
  /** null for a bug; `{type: 'coach_message', id}` for a coach answer. */
  target: { type: string; id: Id } | null;
  description: string;
  note: string | null;
  assigned_to: Id | null;
  platform?: string | null;
  app_version?: string | null;
}

export type StoreStatus = 'active' | 'in_grace' | 'on_hold' | 'cancelled' | 'expired' | 'refunded' | 'revoked';
/** A store subscription as the server reports it (no prices: the stores own them). sandbox = a store test purchase. */
export interface Subscriber {
  user_id: Id;
  display_name: string;
  store: 'google_play' | 'app_store';
  product_key: string;
  status: StoreStatus;
  sandbox: boolean;
  started_at: string;
  renews_on: string | null;
  access_until: string | null;
}

export interface AuditTarget { type: string; id: Id; version?: number; name?: string }
/** who is null for system actions and app users. */
/** role 'system': a server task or a script (seed, create_staff), whose `who` is null; 'user': an app user changing
    their own account (password, email, Google link), never named. */
export interface AuditEntry { id: Id; who: Id | null; role: UserRole | 'system'; action: string; target: AuditTarget; when: string }

export type FeaturedSlotId = 'home_program' | 'explore_exercise' | 'nutrition_food';
export interface FeaturedItem { id: Id; slot: FeaturedSlotId; item_id: Id; start: string; end: string }


/** What the "New sign-in" email calls each client. */
export interface ClientNames { mobile: string; admin: string }
// Type aliases (not interfaces) so a limits group can be read as Record<string, number> by key.
export type WorkoutLimits = { max_kg: number; max_reps: number; max_duration_s: number; max_exercises: number; max_sets_per_exercise: number };
export type DailyLimits = { workouts: number; health_uploads: number; new_activity_sessions: number; new_meals: number; new_photos: number };
export interface Limits { workout: WorkoutLimits; daily: DailyLimits }
export interface Range { min: number; max: number }
/** px, and the stored WebP's quality. */
export type ImageSizes = { photo_max_side: number; thumb_side: number; avatar_side: number; webp_quality: number };
export type ProgressRange = 'week' | 'month' | 'year';
/** What the free plan gets (DECISIONS D-19). limits_enabled off: the limits are kept but refuse nobody (D-24). */
export type Plans = { limits_enabled: boolean; free_routines: number; free_progress_ranges: ProgressRange[] };
/** Upload limits (DECISIONS D-14). The admin media limits can only be stricter than the server's ceilings,
    which are the ends of limits_ranges.uploads. image_min_px is the image's shorter side. */
export type Uploads = {
  photo_max_mb: number; max_photos_total: number;
  image_max_mb: number; image_min_px: number; video_max_mb: number; video_max_s: number;
};
/** What the AI coach may cost (DECISIONS D-2). Days and months are UTC; prices are rupees per million tokens.
    fixed_replies_per_day: safety replies stored per person per day (above it they still show, unsaved). */
export type CoachLimits = { daily_messages: number; fixed_replies_per_day: number; max_output_tokens: number; monthly_budget_inr: number; price_per_mtok_in_inr: number; price_per_mtok_out_inr: number };
/** How long the server keeps each kind of data (DPDP; API.md §20, D-9). */
export type Retention = {
  audit_log_months: number; store_events_months: number; export_file_hours: number; export_row_days: number;
  staging_upload_hours: number; refresh_token_days: number; email_code_days: number;
};
/** How many of their own foods and exercises a person may keep (API.md §20). Lowering it deletes nothing: only new
    ones are refused. */
export type OwnItems = { max_foods: number; max_exercises: number };
/** The privacy (grievance) officer the apps show (DPDP; API.md §20, D-11). Can't be cleared once set. */
export interface GrievanceContact { officer_name: string; email: string; privacy_notice_version: string; breach_contact_email: string }
/** The allowed range of every number setting, by group (API.md §20 AdminConfig.limits_ranges). */
export interface LimitRanges {
  workout: Record<keyof WorkoutLimits, Range>;
  daily: Record<keyof DailyLimits, Range>;
  image_sizes: Record<keyof ImageSizes, Range>;
  plans: { free_routines: Range };
  uploads: Record<keyof Uploads, Range>;
  coach: Record<keyof CoachLimits, Range>;
  retention: Record<keyof Retention, Range>;
  own_items: Record<keyof OwnItems, Range>;
}

export interface UploadLimit { types: string[]; extensions: string[]; max_mb: number; min_px?: number; max_seconds?: number }
export interface UploadLimits { image: UploadLimit; video: UploadLimit }

export type Area =
  | 'dashboard' | 'users' | 'exercises' | 'muscles' | 'mapping' | 'anatomy' | 'media'
  | 'programs' | 'nutrition' | 'featured' | 'reports' | 'subscriptions' | 'config'
  /** Not a nav area (roles.rules): who may read the change log (Recent changes, All changes). */
  | 'audit';
export type Action = 'view' | 'create' | 'edit' | 'delete' | 'publish';
export type RoleMatrix = Record<StaffRole, Record<Area, Action[]>>;

export interface SeriesPoint { date: string; value: number }
