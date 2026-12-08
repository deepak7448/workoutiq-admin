/* Review tools: which simulated test file "Use test file" uploads (sidebar "Upload result" in the prototype).
   Test files are labelled "(simulated)" and carry only a name, type and size (plus the GLB fixture's mesh names from
   anatomy_manifest.json upload_fixtures). Real files picked by the user are read for real (GLB object names). */
import { ANATOMY_MANIFEST } from '@/shared/data';
import { readJson, writeJson, STORAGE_KEYS } from '@/shared/storage';
import type { BodyModel } from '@/shared/types/data';
import type { MediaKind } from '@/shared/types/admin';
import type { UploadInput } from '../types';

export const GLB_SCENARIOS = ['valid', 'missing', 'unknown', 'duplicates', 'renamed', 'wrong_type', 'too_big'] as const;
export const MEDIA_SCENARIOS = ['valid', 'wrong_type', 'too_big', 'too_long', 'too_small'] as const;
export type GlbScenario = (typeof GLB_SCENARIOS)[number];
export type MediaScenario = (typeof MEDIA_SCENARIOS)[number];

const FIXTURE: Record<Exclude<GlbScenario, 'wrong_type' | 'too_big'>, string> = {
  valid: 'valid', missing: 'missing_meshes', unknown: 'unknown_meshes', duplicates: 'duplicates', renamed: 'renamed_meshes',
};

interface Scenarios { glb: GlbScenario; media: MediaScenario }
let state: Scenarios | null = null;
const listeners = new Set<() => void>();
export function getScenarios(): Scenarios {
  if (!state) {
    // session storage is untrusted: unknown values fall back to "valid"
    const raw = readJson<Partial<Record<keyof Scenarios, unknown>>>(STORAGE_KEYS.scenarios, 'session');
    const glb = GLB_SCENARIOS.find((x) => x === raw?.glb) ?? 'valid';
    const media = MEDIA_SCENARIOS.find((x) => x === raw?.media) ?? 'valid';
    state = { glb, media };
  }
  return state;
}
export function setScenario<K extends keyof Scenarios>(k: K, v: Scenarios[K]) {
  state = { ...getScenarios(), [k]: v };
  writeJson(STORAGE_KEYS.scenarios, state, 'session');
  listeners.forEach((l) => l());
}
export function subscribeScenarios(l: () => void) { listeners.add(l); return () => listeners.delete(l); }

const fixture = (id: string) => {
  const f = ANATOMY_MANIFEST.upload_fixtures.fixtures.find((x) => x.fixture_id === id);
  if (!f) throw new Error(`anatomy_manifest.json has no upload fixture ${id}`);
  return f;
};

/** The simulated GLB for the current scenario (mesh names follow the model: male_ -> female_). */
export function glbTestFile(model: BodyModel, scen: GlbScenario = getScenarios().glb): UploadInput {
  const fx = fixture(FIXTURE[scen === 'wrong_type' || scen === 'too_big' ? 'valid' : scen]);
  const rename = (n: string) => (model === 'female' ? n.replace(/^male_/, 'female_') : n);
  const facts = scen === 'wrong_type'
    ? { name: rename('male_placeholder_v2.fbx (simulated)'), type: 'application/octet-stream', size_mb: 18 }
    : scen === 'too_big'
      ? { name: rename('male_placeholder_v2_highpoly.glb (simulated)'), type: 'model/gltf-binary', size_mb: 64 }
      : { name: rename(fx.file_name), type: 'model/gltf-binary', size_mb: 18 };
  return { facts, meshNames: fx.mesh_names, simulated: true };
}

const MEDIA_FILES = {
  image: { valid: { ext: '.jpg', type: 'image/jpeg', size_mb: 1.2, px: 1080 }, wrong_type: { ext: '.gif', type: 'image/gif', size_mb: 0.8, px: 1080 }, too_big: { ext: '.png', type: 'image/png', size_mb: 9, px: 2400 }, too_small: { ext: '.jpg', type: 'image/jpeg', size_mb: 0.1, px: 400 } },
  video: { valid: { ext: '.mp4', type: 'video/mp4', size_mb: 38, seconds: 42 }, wrong_type: { ext: '.mov', type: 'video/quicktime', size_mb: 40, seconds: 42 }, too_big: { ext: '.mp4', type: 'video/mp4', size_mb: 160, seconds: 58 }, too_long: { ext: '.mp4', type: 'video/mp4', size_mb: 70, seconds: 95 } },
} as const;

/** The simulated image or video for the current scenario. "Too small" only affects images, "too long" only videos. */
export function mediaTestFile(exerciseId: string, kind: MediaKind, scen: MediaScenario = getScenarios().media): UploadInput {
  let s: string = scen;
  if ((s === 'too_long' && kind === 'image') || (s === 'too_small' && kind === 'video')) s = 'valid';
  const f = (MEDIA_FILES[kind] as Record<string, { ext: string; type: string; size_mb: number; px?: number; seconds?: number }>)[s];
  return {
    facts: { name: `${exerciseId}${kind === 'image' ? '_cover' : '_demo'}${f.ext} (simulated)`, type: f.type, size_mb: f.size_mb, px: f.px ?? null, seconds: f.seconds ?? null },
    simulated: true,
  };
}
