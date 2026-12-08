/* Content data (exercises, muscles, programs, foods, anatomy manifest, demo.json pieces). Large: import it only from
   the mock API / feature code that needs it, never from the app shell. */
import anatomyManifestJson from '@/data/anatomy_manifest.json';
import demoJson from '@/data/demo.json';
import equipmentJson from '@/data/equipment.json';
import exerciseMusclesJson from '@/data/exercise_muscles.json';
import exercisesJson from '@/data/exercises.json';
import foodsJson from '@/data/foods.json';
import muscleGroupsJson from '@/data/muscle_groups.json';
import musclesJson from '@/data/muscles.json';
import programsJson from '@/data/programs.json';
import subscriptionJson from '@/data/subscription.json';
import workoutCategoriesJson from '@/data/workout_categories.json';
import type {
  AnatomyManifestFile, Equipment, Exercise, ExerciseMuscle, FoodsFile, Muscle, MuscleGroup, ProgramsFile, Routine,
  SubscriptionFile, WorkoutCategory,
} from '@/shared/types/data';

export const ANATOMY_MANIFEST = anatomyManifestJson as unknown as AnatomyManifestFile;
export const EXERCISES = exercisesJson as unknown as Exercise[];
export const EXERCISE_MUSCLES = exerciseMusclesJson as unknown as ExerciseMuscle[];
export const MUSCLES = musclesJson as unknown as Muscle[];
export const MUSCLE_GROUPS = muscleGroupsJson as unknown as MuscleGroup[];
export const EQUIPMENT = equipmentJson as unknown as Equipment[];
export const PROGRAMS = programsJson as unknown as ProgramsFile;
export const FOODS = foodsJson as unknown as FoodsFile;
export const SUBSCRIPTION = subscriptionJson as unknown as SubscriptionFile;
export const WORKOUT_CATEGORIES = workoutCategoriesJson as unknown as WorkoutCategory[];


/** demo.json pieces the admin needs: the demo password (prototype mock, not a secret) and users' custom routines
    (they lock exercise deletes). */
export const DEMO_AUTH = demoJson.demo_auth as { demo_password: string; note: string };
export const DEMO_CUSTOM_ROUTINES = (demoJson.custom_routines ?? []) as unknown as (Routine & { scheduled_day?: string })[];
