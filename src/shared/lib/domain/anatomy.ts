/* Anatomy model rules (spec §7, PLAN.md v0.9 "Replacing a model"). Pure functions: the mesh-mapping UI and the
   API both call them, so the screen can't offer what the server would reject.

   - A version's manifest (mesh_names) is generated from its file's objects. It is never typed.
   - A muscle maps to one or more mesh names, each from that version's manifest, each used once (checkMesh).
   - An upload is diffed against the live version: new meshes start unmapped; muscles that would lose a mesh need
     a decision before publish (versionDiff().needs). Duplicates block the upload. */
import type { Msg } from '@/shared/lib/api/errors';
import type { Id } from '@/shared/types/data';
import type { ModelState, ModelVersion } from '@/shared/types/admin';

export interface ManifestCheck { missing: string[]; unknown: string[]; duplicates: string[] }

/** Compare a file's mesh names with a manifest: missing (in manifest, not file), unknown (in file, not manifest),
    duplicates (more than once in the file). */
export function manifestDiff(fileNames: string[], manifestNames: string[]): ManifestCheck {
  const man = new Set(manifestNames);
  const file = new Set(fileNames);
  const seen = new Set<string>();
  const duplicates: string[] = [];
  const unknown: string[] = [];
  for (const n of fileNames) {
    if (seen.has(n)) { if (!duplicates.includes(n)) duplicates.push(n); } else seen.add(n);
    if (!man.has(n) && !unknown.includes(n)) unknown.push(n);
  }
  return { missing: manifestNames.filter((n) => !file.has(n)), unknown, duplicates };
}

export const currentVersion = (m: ModelState): ModelVersion => {
  const v = m.versions.find((x) => x.status === 'current');
  if (!v) throw new Error(`model ${m.body} has no current version`);
  return v;
};
export const draftVersions = (m: ModelState) => m.versions.filter((v) => v.status === 'draft').sort((a, b) => b.version - a.version);
export const versionOf = (m: ModelState, n: number) => m.versions.find((v) => v.version === n) ?? null;

/** Mapping edits are allowed on a draft, or on the live version while no draft exists. */
export const meshEditable = (m: ModelState, v: ModelVersion) => v.status === 'draft' || (v.status === 'current' && draftVersions(m).length === 0);

/** The muscle (other than exceptId) that already uses this mesh, if any. */
export function meshUsedBy(map: Record<Id, string[]>, name: string, exceptId?: Id | null): Id | undefined {
  return Object.keys(map).find((id) => id !== exceptId && (map[id] ?? []).includes(name));
}

/** The one gate every mesh name passes (UI and save). Returns null when the name is allowed for this muscle. */
export function checkMesh(v: Pick<ModelVersion, 'mesh_names'>, map: Record<Id, string[]>, muscleId: Id, name: string, muscleName: (id: Id) => string): Msg | null {
  if (!v.mesh_names.includes(name)) return { key: 'anatomy.mesh_must_come_from_manifest' };
  const other = meshUsedBy(map, name, muscleId);
  if (other) return { key: 'anatomy.mesh_already_used', params: { mesh: name, name: muscleName(other) } };
  return null;
}

/** Mesh names of a version no muscle uses yet (the options a picker may offer). */
export function unusedMeshes(v: Pick<ModelVersion, 'mesh_names'>, map: Record<Id, string[]>): string[] {
  const used = new Set(Object.values(map).flat());
  return v.mesh_names.filter((n) => !used.has(n));
}

/** Validate a whole mapping before save: unknown muscles, names outside the manifest, names used twice. */
export function validateMeshMapping(v: Pick<ModelVersion, 'mesh_names'>, map: Record<Id, string[]>, muscleIds: Set<Id>, muscleName: (id: Id) => string): { muscleId: Id | null; msg: Msg } | null {
  for (const id of Object.keys(map)) {
    if (!muscleIds.has(id)) return { muscleId: id, msg: { key: 'mapping.rule_unknown_muscle' } };
    for (const n of map[id] ?? []) {
      const e = checkMesh(v, map, id, n, muscleName);
      if (e) return { muscleId: id, msg: e };
    }
    if (new Set(map[id]).size !== (map[id] ?? []).length) {
      const dup = (map[id] ?? []).find((n, i, a) => a.indexOf(n) !== i) as string;
      return { muscleId: id, msg: { key: 'anatomy.mesh_already_used', params: { mesh: dup, name: muscleName(id) } } };
    }
  }
  return null;
}

export type LostState = 'needs' | 'remapped' | 'no_mesh';
export interface LostMuscle { id: Id; names: string[]; state: LostState; kept: string[]; partial: boolean }
export interface VersionDiff {
  added: string[];
  removed: string[];
  removedUnmapped: string[];
  lost: LostMuscle[];
  needs: LostMuscle[];
}

/** A version (usually a draft) against the live one. `mapping` overrides the version's saved mapping (an open form). */
export function versionDiff(model: ModelState, v: ModelVersion, mapping?: Record<Id, string[]>): VersionDiff {
  const live = currentVersion(model);
  const map = mapping ?? v.mapping;
  const inVer = new Set(v.mesh_names);
  const inLive = new Set(live.mesh_names);
  const added = v.mesh_names.filter((n) => !inLive.has(n));
  const removed = live.mesh_names.filter((n) => !inVer.has(n));
  const lost: LostMuscle[] = [];
  if (v !== live && v.version !== live.version) {
    for (const id of Object.keys(live.mapping)) {
      const names = (live.mapping[id] ?? []).filter((n) => !inVer.has(n));
      if (!names.length) continue;
      const kept = (map[id] ?? []).filter((n) => inVer.has(n));
      const partial = kept.length > 0;
      const acc = v.noMesh?.[id];
      const remapped = (map[id] ?? []).some((n) => !(live.mapping[id] ?? []).includes(n));
      const state: LostState = remapped ? 'remapped' : acc && acc.partial === partial ? 'no_mesh' : 'needs';
      lost.push({ id, names, state, kept, partial });
    }
  }
  const lostNames = new Set(lost.flatMap((l) => l.names));
  return { added, removed, removedUnmapped: removed.filter((n) => !lostNames.has(n)), lost, needs: lost.filter((l) => l.state === 'needs') };
}

export const sideOfMesh = (n: string): 'left' | 'right' | '' => (/__l$/.test(n) ? 'left' : /__r$/.test(n) ? 'right' : '');

/* ---- GLB: read the file's own object names (the real manifest source) ------------------------------------------
   A .glb is a 12-byte header ("glTF", version 2, length) then chunks; the first chunk is JSON. Mesh objects are the
   nodes that carry a `mesh`; three.js names each scene object after its node, so these names are what the 3D
   module's listMeshes() would report for the file. No three.js needed to read them. */
export class GlbParseError extends Error {}

export function parseGlbMeshNames(buf: ArrayBuffer): string[] {
  if (buf.byteLength < 20) throw new GlbParseError('too short');
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new GlbParseError('not a glTF binary (magic)');
  if (dv.getUint32(4, true) !== 2) throw new GlbParseError('unsupported glTF version');
  const chunkLen = dv.getUint32(12, true);
  if (dv.getUint32(16, true) !== 0x4e4f534a) throw new GlbParseError('first chunk is not JSON');
  if (20 + chunkLen > buf.byteLength) throw new GlbParseError('truncated JSON chunk');
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, chunkLen)));
  } catch {
    throw new GlbParseError('JSON chunk does not parse');
  }
  // the file is untrusted: read only well-typed fields
  const doc = (json && typeof json === 'object' ? json : {}) as { nodes?: unknown; meshes?: unknown };
  const nodes = Array.isArray(doc.nodes) ? doc.nodes : [];
  const meshes = Array.isArray(doc.meshes) ? doc.meshes : [];
  const nameOf = (o: unknown) => (o && typeof o === 'object' && typeof (o as { name?: unknown }).name === 'string' ? (o as { name: string }).name : null);
  const out: string[] = [];
  nodes.forEach((n: unknown, i) => {
    const mesh = n && typeof n === 'object' ? (n as { mesh?: unknown }).mesh : undefined;
    if (typeof mesh !== 'number') return;
    out.push(nameOf(n) ?? nameOf(meshes[mesh]) ?? `node_${i}`);
  });
  return out;
}
