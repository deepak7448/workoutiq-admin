/* Types for the canonical workoutIQ data (fitzone-design/data/*.json, synced into src/data by `npm run sync`).
   They describe the JSON as it is; the admin's own state (status, versions, media slots) lives in ./admin.ts. */

export type Id = string;

// ---- content ---------------------------------------------------------------------------------------------
export type Difficulty = 'beginner' | 'intermediate' | 'advanced';
export type ExerciseType = 'compound' | 'isolation';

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
  secondary_function: string;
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
export interface ProgramsFile { version: string; programs: Program[]; [k: string]: unknown }

export interface WorkoutCategory { id: Id; name: string; description: string; level: string; days_per_week: number; equipment_note: string }

export interface Portion { id: Id; label: string; grams: number; approx?: boolean; basis?: string; flag?: string }
export type DietTag = 'veg' | 'vegan' | 'egg' | 'non_veg';
export interface Food {
  id: Id;
  display_name: string;
  hindi_name: string;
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
export interface FoodsFile { foods: Food[]; [k: string]: unknown }

export interface PlanPrice { id: Id; label: string; amount_inr: number; period: 'month' | 'year'; example: boolean }
export interface SubscriptionPlan { id: Id; name: string; price?: null; prices?: PlanPrice[]; price_note?: string }
export interface SubscriptionFile { plans: SubscriptionPlan[]; [k: string]: unknown }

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
export type BodyModel = 'male' | 'female';
export interface ManifestModel {
  model_id: Id;
  display_name: string;
  body: BodyModel;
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

// ---- admin sample data (admin_demo.json) -----------------------------------------------------------------------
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
  last_active: string;
  workouts_logged: number;
  country: string;
  role: UserRole;
  demo_user?: boolean;
}

export type ReportType = 'content_error' | 'bug' | 'coach_answer';
export type ReportStatus = 'open' | 'in_review' | 'resolved';
export interface Report {
  id: Id;
  type: ReportType;
  status: ReportStatus;
  created: string;
  reporter_id: Id;
  target: { type: string; id: Id; [k: string]: unknown };
  description: string;
  note: string | null;
  assigned_to: Id | null;
  platform?: string;
  app_version?: string;
}

export interface Subscriber {
  user_id: Id;
  price_id: 'monthly' | 'yearly';
  amount_inr: number;
  example_price: boolean;
  store: 'google_play' | 'app_store';
  started_on: string;
  status: 'active' | 'cancelled';
  renews_on: string | null;
  access_until: string | null;
}

export interface AuditTarget { type: string; id: Id; version?: number; name?: string }
export interface AuditEntry { id: Id; who: Id; role: StaffRole; action: string; target: AuditTarget; when: string }

export type FeaturedSlotId = 'home_program' | 'explore_exercise' | 'nutrition_food';
export interface FeaturedItem { id: Id; slot: FeaturedSlotId; item_id: Id; start: string; end: string }

export interface AppConfig {
  coach_enabled: boolean;
  form_check_enabled: boolean;
  maintenance_message: string;
  maintenance_message_max_chars: number;
  min_app_version: string;
  min_app_version_pattern: string;
  note?: string;
}

export interface UploadLimit { types: string[]; extensions: string[]; max_mb: number; min_px?: number; max_seconds?: number }
export interface UploadLimits { image: UploadLimit; video: UploadLimit; glb: UploadLimit; [k: string]: unknown }

export type Area =
  | 'dashboard' | 'users' | 'exercises' | 'muscles' | 'mapping' | 'anatomy' | 'media'
  | 'programs' | 'nutrition' | 'featured' | 'reports' | 'subscriptions' | 'config';
export type Action = 'view' | 'create' | 'edit' | 'delete' | 'publish';
export type RoleMatrix = Record<StaffRole, Record<Area, Action[]>>;

export interface SeriesPoint { date: string; value: number }
export interface AdminDemoFile {
  as_of: string;
  users: AdminUser[];
  admin_staff: { accounts: { user_id: Id; role: StaffRole }[]; [k: string]: unknown };
  roles: { actions: Action[]; areas: { id: Area; applicable_actions: Action[] }[]; matrix: RoleMatrix; [k: string]: unknown };
  analytics: {
    as_of: string;
    week: { start: string; end: string };
    kpis: { id: string; value: number }[];
    series: { id: 'daily_active_users' | 'workouts_per_day'; points: SeriesPoint[] }[];
    [k: string]: unknown;
  };
  reports: { items: Report[]; [k: string]: unknown };
  subscribers: { rows: Subscriber[]; [k: string]: unknown };
  audit_log: { entries: AuditEntry[]; [k: string]: unknown };
  featured: { slots: { id: FeaturedSlotId; source: 'programs' | 'exercises' | 'foods' }[]; items: FeaturedItem[]; [k: string]: unknown };
  app_config: AppConfig;
  upload_limits: UploadLimits;
  [k: string]: unknown;
}

export interface SimulationMode { id: ConnectionMode; label: string; delay_ms: number; result: 'success' | 'offline' | 'server'; help: string }
export type ConnectionMode = 'normal' | 'slow' | 'offline' | 'server_error';
