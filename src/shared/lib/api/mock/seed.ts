/* The demo store's starting state, built from the synced canonical data (never forked). Content counts as
   published (admin_demo.json conventions.exercise_status); every media slot starts "Media pending"; each body
   model starts at v1, the placeholder mannequin, with its mapping read from anatomy_manifest.json. */
import {
  ADMIN_DEMO, ANATOMY_MANIFEST, DEMO_CUSTOM_ROUTINES, EQUIPMENT, EXERCISES, EXERCISE_MUSCLES, FOODS, MUSCLES, MUSCLE_GROUPS, PROGRAMS,
} from '@/shared/data';
import type { DbShape, ExerciseMedia, ModelState } from '@/shared/types/admin';
import type { BodyModel } from '@/shared/types/data';

const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o)) as T;

export const pendingMedia = (): ExerciseMedia => ({
  image: { status: 'pending', current: null, history: [] },
  video: { status: 'pending', current: null, history: [] },
});

export const MODELS: BodyModel[] = ['male', 'female'];

function seedModel(body: BodyModel): ModelState {
  const m = ANATOMY_MANIFEST.models.find((x) => x.body === body);
  if (!m) throw new Error(`anatomy_manifest.json has no ${body} model`);
  const mapping: Record<string, string[]> = Object.fromEntries(MUSCLES.map((mu) => [mu.id, [] as string[]]));
  for (const s of m.structures) (mapping[s.structure_id] ??= []).push(s.mesh_name);
  return {
    body,
    versions: [{
      version: m.version, status: 'current', placeholder: m.placeholder, uploaded: m.generated_at, by: null, size_mb: null,
      file_name: null, mesh_names: m.structures.map((s) => s.mesh_name), mapping, noMesh: {},
    }],
    history: [],
  };
}

/** A cheap fingerprint of the canonical data, so a `npm run sync` with new data resets stored demo state. */
function fingerprint(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

let seedId: string | null = null;
export function seedVersion(): string {
  seedId ??= fingerprint(JSON.stringify([ADMIN_DEMO, EXERCISES.length, EXERCISE_MUSCLES.length, MUSCLES, MUSCLE_GROUPS, PROGRAMS.programs.length, FOODS.foods.length, ANATOMY_MANIFEST.models.map((m) => m.generated_at)]));
  return seedId;
}

export function freshDb(): DbShape {
  const exercises = clone(EXERCISES).map((e) => ({ ...e, status: 'published' as const, updated: null, updated_by: null }));
  return {
    seed: seedVersion(),
    exercises,
    exm: clone(EXERCISE_MUSCLES),
    muscles: clone(MUSCLES),
    groups: clone(MUSCLE_GROUPS),
    equipment: clone(EQUIPMENT),
    programs: clone(PROGRAMS.programs).map((p) => ({ ...p, status: 'published' as const })),
    custom: clone(DEMO_CUSTOM_ROUTINES),
    foods: clone(FOODS.foods),
    users: clone(ADMIN_DEMO.users),
    reports: clone(ADMIN_DEMO.reports.items),
    subscribers: clone(ADMIN_DEMO.subscribers.rows),
    audit: clone(ADMIN_DEMO.audit_log.entries),
    featured: clone(ADMIN_DEMO.featured.items),
    config: clone(ADMIN_DEMO.app_config),
    media: Object.fromEntries(exercises.map((e) => [e.id, pendingMedia()])),
    models: { male: seedModel('male'), female: seedModel('female') },
    seq: 0,
  };
}
