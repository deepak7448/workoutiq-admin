import { describe, expect, it, vi } from 'vitest';
import { DEMO_AUTH } from '@/shared/data';
import { getApi, ApiError } from '@/shared/lib/api';
import { setMode, SLOW_LINE_AFTER_MS } from '@/shared/lib/api/connection';
import { devSignInAs } from '@/shared/lib/api/mock/server';
import { glbTestFile } from '@/shared/lib/api/mock/scenarios';
import { blankExercise } from '@/shared/lib/domain/content';
import { parseGlbMeshNames, GlbParseError, validateMeshMapping } from '@/shared/lib/domain/anatomy';
import { buildGlb } from './helpers/glb';

const api = () => getApi();
async function fails(p: Promise<unknown>): Promise<ApiError> {
  try { await p; } catch (e) { if (e instanceof ApiError) return e; throw e; }
  throw new Error('expected the call to fail');
}

describe('auth', () => {
  it('field errors first, then generic wrong-credentials, then a session for a staff account', async () => {
    const e1 = await fails(api().auth.signIn('', '', {}));
    expect(e1.kind).toBe('validation');
    expect(Object.keys(e1.fields ?? {})).toEqual(['email', 'password']);
    const e2 = await fails(api().auth.signIn('meera.k@example.com', 'wrong'));
    expect(e2.msg?.key).toBe('sign_in.error_wrong');
    const s = await api().auth.signIn('MEERA.K@example.com', DEMO_AUTH.demo_password);
    expect(s.role).toBe('admin');
    expect(api().auth.session()?.userId).toBe('u_022');
  });
  it('a non-staff account gets not_staff (only with the right password)', async () => {
    expect((await fails(api().auth.signIn('diya.r@example.com', DEMO_AUTH.demo_password))).msg?.key).toBe('sign_in.not_staff');
    expect((await fails(api().auth.signIn('diya.r@example.com', 'wrong'))).msg?.key).toBe('sign_in.error_wrong');
  });
  it('a tampered stored session is ignored', async () => {
    localStorage.setItem('wiq-admin.session.v1', JSON.stringify({ userId: 'u_022', role: 'superuser' }));
    const { __resetSessionForTests } = await import('@/shared/lib/api/mock/server');
    __resetSessionForTests();
    expect(api().auth.session()).toBeNull();
    expect((await fails(api().users.list())).kind).toBe('unauthenticated');
  });
});

describe('RBAC is enforced by the API, not just the UI', () => {
  it('support cannot create exercises or read config', async () => {
    devSignInAs('support');
    const e = await fails(api().exercises.create({ ...blankExercise(), name: 'Test press', slug: 'test-press', category: 'chest' }));
    expect(e.kind).toBe('forbidden');
    expect((await fails(api().config.get())).kind).toBe('forbidden');
    await expect(api().exercises.list()).resolves.toBeInstanceOf(Array);
  });
  it('content editor cannot upload the anatomy model (view only) or open users', async () => {
    devSignInAs('content_editor');
    expect((await fails(api().anatomy.uploadGlb(glbTestFile('valid')))).kind).toBe('forbidden');
    expect((await fails(api().users.list())).kind).toBe('forbidden');
  });
  it('every write is audited with who and role', async () => {
    devSignInAs('admin');
    const before = (await api().audit.list()).length;
    await api().config.set('coach_enabled', false);
    const log = await api().audit.list();
    expect(log.length).toBe(before + 1);
    expect(log[0]).toMatchObject({ who: 'u_022', role: 'admin' });
  });
});

describe('connection modes', () => {
  it('offline fails at once and changes nothing', async () => {
    devSignInAs('admin');
    const before = (await api().config.get()).values.coach_enabled;
    setMode('offline');
    expect((await fails(api().config.set('coach_enabled', !before))).kind).toBe('offline');
    setMode('normal');
    expect((await api().config.get()).values.coach_enabled).toBe(before);
  });
  it('server error fails after its delay; slow answers after 15 s', async () => {
    vi.useFakeTimers();
    devSignInAs('admin');
    setMode('server_error');
    const p = fails(api().users.list());
    await vi.advanceTimersByTimeAsync(1500);
    expect((await p).kind).toBe('server');
    setMode('slow');
    let done = false;
    const q = api().users.list().then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(SLOW_LINE_AFTER_MS);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(6000);
    await q;
    expect(done).toBe(true);
  });
  it('aborting a request rejects with cancelled', async () => {
    vi.useFakeTimers();
    devSignInAs('admin');
    setMode('slow');
    const c = new AbortController();
    const p = fails(api().users.list({ signal: c.signal }));
    c.abort();
    expect((await p).kind).toBe('cancelled');
  });
});

describe('anatomy: mesh IDs only from the manifest', () => {
  // D-22: no role may save a mapping any more, so the rule is checked on the shared validator the API uses
  const name = (id: string) => id;
  it('rejects a mesh name that is not in the version manifest', async () => {
    devSignInAs('admin');
    const live = (await api().anatomy.model()).versions.find((v) => v.status === 'current')!;
    const ids = new Set(Object.keys(live.mapping));
    const bad = validateMeshMapping(live, { ...live.mapping, deltoid_lateral: ['made_up_mesh__l'] }, ids, name);
    expect(bad).toMatchObject({ muscleId: 'deltoid_lateral' });
    expect(validateMeshMapping(live, live.mapping, ids, name)).toBeNull();
  });
  it('rejects the same mesh mapped to two muscles', async () => {
    devSignInAs('admin');
    const live = (await api().anatomy.model()).versions.find((v) => v.status === 'current')!;
    const [a, b] = Object.keys(live.mapping).filter((k) => live.mapping[k].length);
    expect(validateMeshMapping(live, { ...live.mapping, [b]: [...live.mapping[b], live.mapping[a][0]] }, new Set(Object.keys(live.mapping)), name)).not.toBeNull();
  });
  it('admin may not upload a GLB or save a mapping (view only)', async () => {
    devSignInAs('admin');
    const live = (await api().anatomy.model()).versions[0];
    expect((await fails(api().anatomy.uploadGlb(glbTestFile('valid')))).kind).toBe('forbidden');
    expect((await fails(api().anatomy.saveMeshMapping(live.version, live.mapping))).kind).toBe('forbidden');
  });
});

describe('GLB parsing (real files)', () => {
  it('reads node names that carry a mesh', () => {
    expect(parseGlbMeshNames(buildGlb(['a__l', 'a__r']))).toEqual(['a__l', 'a__r']);
  });
  it('rejects non-GLB bytes and broken JSON safely', () => {
    expect(() => parseGlbMeshNames(new TextEncoder().encode('not a glb file at all').buffer as ArrayBuffer)).toThrow(GlbParseError);
    const bad = buildGlb(['x']);
    new Uint8Array(bad)[20] = 0x7b + 1;
    expect(() => parseGlbMeshNames(bad)).toThrow(GlbParseError);
  });
});
