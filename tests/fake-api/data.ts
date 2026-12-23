/* TEST-ONLY. The fake backend's seed, read straight from the canonical seed files in ../fitzone-design/data/ (the same
   files the FastAPI seed loads; never copied into the admin app, which reads every record from the backend). */
import type {
  Equipment, Exercise, ExerciseMuscle, Muscle, MuscleGroup, Routine, WorkoutCategory,
} from '@/shared/types/data';
import adminDemoJson from '../../../fitzone-design/data/admin_demo.json';
import demoJson from '../../../fitzone-design/data/demo.json';
import equipmentJson from '../../../fitzone-design/data/equipment.json';
import exerciseMusclesJson from '../../../fitzone-design/data/exercise_muscles.json';
import exercisesJson from '../../../fitzone-design/data/exercises.json';
import foodsJson from '../../../fitzone-design/data/foods.json';
import muscleGroupsJson from '../../../fitzone-design/data/muscle_groups.json';
import musclesJson from '../../../fitzone-design/data/muscles.json';
import programsJson from '../../../fitzone-design/data/programs.json';
import subscriptionJson from '../../../fitzone-design/data/subscription.json';
import workoutCategoriesJson from '../../../fitzone-design/data/workout_categories.json';
import type { AdminDemoFile, FoodsFile, ProgramsFile, SubscriptionFile } from './types';

export const ADMIN_DEMO = adminDemoJson as unknown as AdminDemoFile;
export const EXERCISES = exercisesJson as unknown as Exercise[];
export const EXERCISE_MUSCLES = exerciseMusclesJson as unknown as ExerciseMuscle[];
export const MUSCLES = musclesJson as unknown as Muscle[];
export const MUSCLE_GROUPS = muscleGroupsJson as unknown as MuscleGroup[];
export const EQUIPMENT = equipmentJson as unknown as Equipment[];
export const PROGRAMS = programsJson as unknown as ProgramsFile;
export const FOODS = foodsJson as unknown as FoodsFile;
export const SUBSCRIPTION = subscriptionJson as unknown as SubscriptionFile;
export const WORKOUT_CATEGORIES = workoutCategoriesJson as unknown as WorkoutCategory[];

/** The seed staff accounts' password (demo.json demo_auth: sample data, not a secret). */
export const DEMO_AUTH = demoJson.demo_auth as { demo_password: string; note: string };
/** People's custom routines (they lock exercise deletes). */
export const DEMO_CUSTOM_ROUTINES = (demoJson.custom_routines ?? []) as unknown as (Routine & { scheduled_day?: string })[];

/** The fake server's "today" (admin_demo.json as_of), so featured states read the same on any day. */
export const TODAY = ADMIN_DEMO.as_of;

/** Now as an IST timestamp like the server's ("2026-12-07T10:20:00+05:30"). */
export function nowIst(now = Date.now()): string {
  return new Date(now + 5.5 * 3600e3).toISOString().slice(0, 19) + '+05:30';
}
