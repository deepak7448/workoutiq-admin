/* The one 3D body the apps ship (D-22: no uploads, no versions on the server). Its mesh names per muscle come from
   the bundled anatomy_manifest.json, the same file the 3D module is built from. Read only. */
// The manifest file alone, not the content barrel (which would add every exercise to the muscles and anatomy pages).
import anatomyManifestJson from '@/data/anatomy_manifest.json';
import type { AnatomyManifestFile, Id, ManifestModel } from '@/shared/types/data';

export const BODY_MODEL: ManifestModel = (anatomyManifestJson as unknown as AnatomyManifestFile).models[0];

/** Muscle id -> its mesh names in the 3D body (in manifest order), indexed once. */
export const BODY_MESHES: ReadonlyMap<Id, string[]> = BODY_MODEL.structures.reduce((m, s) => {
  m.set(s.structure_id, [...(m.get(s.structure_id) ?? []), s.mesh_name]);
  return m;
}, new Map<Id, string[]>());

export const meshesOf = (muscleId: Id): string[] => BODY_MESHES.get(muscleId) ?? [];
