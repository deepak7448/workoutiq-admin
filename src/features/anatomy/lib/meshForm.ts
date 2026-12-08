/* Mesh-ID mapping form state (pure). A muscle's meshes are a set kept in manifest order, so adding back what was
   removed leaves the form clean. Names only ever come from the version's manifest (the editor offers nothing else,
   and checkMesh / validateMeshMapping reject anything else before save). */
import type { Id } from '@/shared/types/data';

export type MeshMap = Record<Id, string[]>;

/** The form's starting point: every muscle (in list order), its saved meshes. */
export function initialMap(muscleIds: Id[], saved: MeshMap): MeshMap {
  return Object.fromEntries(muscleIds.map((id) => [id, (saved[id] ?? []).slice()]));
}

export function sameMap(a: MeshMap, b: MeshMap): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const x = a[k] ?? [];
    const y = b[k] ?? [];
    if (x.length !== y.length || x.some((n, i) => n !== y[i])) return false;
  }
  return true;
}

/** Add a name to a muscle, keeping manifest order (order: mesh name -> index in the manifest). */
export function withMesh(map: MeshMap, id: Id, name: string, order: Map<string, number>): MeshMap {
  const cur = map[id] ?? [];
  if (cur.includes(name)) return map;
  const at = (n: string) => order.get(n) ?? Number.MAX_SAFE_INTEGER;
  return { ...map, [id]: [...cur, name].sort((a, b) => at(a) - at(b)) };
}

export function withoutMesh(map: MeshMap, id: Id, name: string): MeshMap {
  return { ...map, [id]: (map[id] ?? []).filter((n) => n !== name) };
}
