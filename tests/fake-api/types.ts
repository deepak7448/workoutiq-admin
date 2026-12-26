/* TEST-ONLY. Shapes of the fake backend's store and of the seed file it reads (admin_demo.json). */
import type { AdminExercise, ContentStatus, ExerciseMedia, Muscle } from '@/shared/types/admin';
import type {
  Action, AdminUser, Area, AuditEntry, ClientNames, CoachLimits, FeaturedSlotId, GrievanceContact, Id, ImageSizes, LimitRanges, Limits,
  OwnItems, Plans, Retention, RoleMatrix, SeriesPoint, StaffRole, UploadLimits, Uploads, Equipment, ExerciseMuscle, FeaturedItem,
  Food, MuscleGroup, Program, Report, Routine, Subscriber,
} from '@/shared/types/data';

/** A program as the fake server stores it: rows by exercise id; reads add the names (programView). */
export type StoredProgram = Program & { status: ContentStatus };

// the seed files' shapes
export interface ProgramsFile { version: string; programs: Program[]; [k: string]: unknown }
export interface FoodsFile { foods: Food[]; [k: string]: unknown }
export interface PlanPrice { id: Id; label: string; amount_inr: number; period: 'month' | 'year'; example: boolean }
export interface PlanFileEntry { id: Id; name: string; price?: null; prices?: PlanPrice[]; price_note?: string }
export interface SubscriptionFile { plans: PlanFileEntry[]; [k: string]: unknown }


/** A person in admin_demo.json: the server's AdminUser plus demo-only fields the mock drops. */
export type DemoUser = AdminUser & { last_active: string; country: string; demo_user?: boolean };

/** A subscriber row in admin_demo.json (the prototype's older shape; the mock turns it into a Subscriber). */
export interface DemoSubscriber {
  user_id: Id; price_id: 'monthly' | 'yearly'; amount_inr: number; example_price: boolean; store: Subscriber['store'];
  started_on: string; status: 'active' | 'cancelled'; renews_on: string | null; access_until: string | null;
}

/** The app config as the seed stores it (flat); the fake answers in the server's AdminConfig shape. */
export interface AppConfig {
  coach_enabled: boolean;
  form_check_enabled: boolean;
  maintenance_message: string;
  maintenance_message_max_chars: number;
  maintenance_message_forbidden_pattern: string;
  min_app_version: string;
  min_app_version_pattern: string;
  client_names: ClientNames;
  client_name_max_chars: number;
  client_name_pattern: string;
  limits: Limits;
  image_sizes: ImageSizes;
  plans: Plans;
  uploads: Uploads;
  coach: CoachLimits;
  sandbox_purchase_accounts: string[];
  sandbox_purchase_accounts_max: number;
  retention: Retention;
  own_items: OwnItems;
  grievance_contact: GrievanceContact | null;
  limits_ranges: LimitRanges;
  note?: string;
}

export interface AdminDemoFile {
  as_of: string;
  users: DemoUser[];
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
  subscribers: { rows: DemoSubscriber[]; [k: string]: unknown };
  audit_log: { entries: AuditEntry[]; [k: string]: unknown };
  featured: { slots: { id: FeaturedSlotId; source: 'programs' | 'exercises' | 'foods' }[]; items: FeaturedItem[]; [k: string]: unknown };
  app_config: AppConfig;
  upload_limits: UploadLimits & { [k: string]: unknown };
  [k: string]: unknown;
}

export interface SimulationMode { id: ConnectionMode; label: string; delay_ms: number; result: 'success' | 'offline' | 'server'; help: string }
export type ConnectionMode = 'normal' | 'slow' | 'offline' | 'server_error';

/** Everything the fake store keeps (one JSON document in localStorage). */
export interface DbShape {
  seed: string;
  exercises: AdminExercise[];
  exm: ExerciseMuscle[];
  muscles: Muscle[];
  groups: MuscleGroup[];
  equipment: Equipment[];
  programs: StoredProgram[];
  custom: Routine[];
  foods: Food[];
  users: AdminUser[];
  reports: Report[];
  subscribers: Subscriber[];
  audit: AuditEntry[];
  featured: FeaturedItem[];
  config: AppConfig;
  media: Record<Id, ExerciseMedia>;
  /** Video checks that finished, for the uploader's notifications; reason: why it was refused (null: ready). */
  videoChecks: { id: Id; exercise_id: Id; by: Id; at: string; reason: string | null }[];
  /** When each staff member last marked their notifications seen. */
  notificationsSeen: Record<Id, string>;
  /** The last sign-in attempt's "Remember me" (tests read it). */
  seq: number;
}
