/* Test fixture: a minimal valid .glb whose nodes carry the given mesh names. */
export function buildGlb(meshNames: string[]): ArrayBuffer {
  const json = JSON.stringify({
    asset: { version: '2.0', generator: 'workoutiq-admin test fixture' },
    meshes: [{ name: 'shared', primitives: [] }],
    nodes: meshNames.map((name) => ({ name, mesh: 0 })),
  });
  let bytes = new TextEncoder().encode(json);
  const pad = (4 - (bytes.length % 4)) % 4;
  if (pad) { const b = new Uint8Array(bytes.length + pad).fill(0x20); b.set(bytes); bytes = b; }
  const total = 12 + 8 + bytes.length;
  const buf = new ArrayBuffer(total);
  const dv = new DataView(buf);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  dv.setUint32(12, bytes.length, true);
  dv.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(buf, 20).set(bytes);
  return buf;
}
