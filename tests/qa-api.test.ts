/* QA round (API): an ended or tampered session ends centrally (Q3, Q7), staff accounts only by an admin and never
   the last active admin (Q4), enum / key checks on status and config (Q6), routines only with known exercises (Q2),
   GLB version numbers never reused (Q10), Review tools refuse suspended accounts (Q9). */
import { describe, expect, it } from 'vitest';
import { getApi, ApiError } from '@/shared/lib/api';
import { devSignInAs, readSession, staffSuspended } from '@/shared/lib/api/mock/server';
import { glbTestFile } from '@/shared/lib/api/mock/scenarios';
import { writeSession } from '@/shared/lib/api/mock/sessionStore';
import { getDb } from '@/shared/lib/api/mock/store';
import { sessionEnded } from '@/shared/lib/api/sessionEnd';
import type { ProgramInput } from '@/shared/lib/domain/content';

const api = () => getApi();
async function fails(p: Promise<unknown>): Promise<ApiError> {
  try { await p; } catch (e) { if (e instanceof ApiError) return e; throw e; }
  throw new Error('expected the call to fail');
}
const user = (id: string) => {
  const u = getDb().users.find((x) => x.id === id);
  if (!u) throw new Error(id);
  return u;
};

describe('Q3 / Q7: an invalid session ends, centrally', () => {
  it('suspended account: a read is unauthenticated (before RBAC), the session is cleared and marked ended', async () => {
    devSignInAs('content_editor');
    user('u_023').status = 'suspended';
    expect((await fails(api().exercises.list())).kind).toBe('unauthenticated');
    expect(readSession()).toBeNull();
    expect(sessionEnded()).toBe(true);
  });
  it('an action ends it the same way', async () => {
    devSignInAs('admin');
    user('u_022').status = 'suspended';
    expect((await fails(api().config.set('coach_enabled', false))).kind).toBe('unauthenticated');
    expect(readSession()).toBeNull();
    expect(getDb().config.coach_enabled).toBe(true);
  });
  it('a stored role that is not the server\'s (edited storage) is not trusted: verify and reads end the session', async () => {
    const s = devSignInAs('support');
    if (!s) throw new Error('no session');
    writeSession({ ...s, role: 'admin' });
    expect((await fails(api().auth.verify())).kind).toBe('unauthenticated');
    expect(readSession()).toBeNull();
    writeSession({ ...s, role: 'admin' });
    expect((await fails(api().users.list())).kind).toBe('unauthenticated');
    expect(readSession()).toBeNull();
  });
  it('a valid session verifies (the server\'s role); sign-in errors never end anything', async () => {
    devSignInAs('support');
    expect((await api().auth.verify()).role).toBe('support');
    expect(sessionEnded()).toBe(false);
    devSignInAs(null);
    expect((await fails(api().users.list())).kind).toBe('unauthenticated');
    expect(sessionEnded()).toBe(false); // nobody was signed in: nothing "ended"
    expect((await fails(api().auth.signIn('meera.k@example.com', 'wrong'))).kind).toBe('validation');
  });
});

describe('Q4: staff accounts', () => {
  it('support cannot suspend the admin (or any staff); the admin stays active', async () => {
    devSignInAs('support');
    const e = await fails(api().users.setStatus('u_022', 'suspended'));
    expect(e.kind).toBe('forbidden');
    expect(e.msg?.key).toBe('users.staff_admin_only');
    expect((await fails(api().users.setStatus('u_023', 'suspended'))).kind).toBe('forbidden');
    expect(user('u_022').status).toBe('active');
    expect(getDb().audit.some((a) => a.action === 'user.suspend' && a.target.id === 'u_022')).toBe(false);
  });
  it('support can still suspend and restore app users', async () => {
    devSignInAs('support');
    expect((await api().users.setStatus('u_002', 'suspended')).status).toBe('suspended');
    expect((await api().users.setStatus('u_002', 'active')).status).toBe('active');
  });
  it('the admin can suspend and restore other staff, never their own account', async () => {
    devSignInAs('admin');
    expect((await api().users.setStatus('u_024', 'suspended')).status).toBe('suspended');
    expect((await api().users.setStatus('u_024', 'active')).status).toBe('active');
    expect((await fails(api().users.setStatus('u_022', 'suspended'))).msg?.key).toBe('users.staff_self_note');
  });
  it('the last active admin is never suspended', async () => {
    devSignInAs('admin');
    // the data now says u_023 is the only admin account (u_022 keeps its staff sign-in but not the admin row)
    user('u_022').role = 'support';
    user('u_023').role = 'admin';
    const e = await fails(api().users.setStatus('u_023', 'suspended'));
    expect(e.kind).toBe('conflict');
    expect(e.msg?.key).toBe('users.last_admin');
    expect(user('u_023').status).toBe('active');
  });
  it('staff accounts are never deleted (so the last admin cannot be)', async () => {
    devSignInAs('admin');
    expect((await fails(api().users.delete('u_023', user('u_023').email))).msg?.key).toBe('users.staff_cant_delete');
  });
});

describe('Q6: enums and setting keys are checked', () => {
  it('users.setStatus with an unknown status is a validation error and changes nothing', async () => {
    devSignInAs('admin');
    const e = await fails(api().users.setStatus('u_002', 'banned' as never));
    expect(e.kind).toBe('validation');
    expect(e.fields?.status?.key).toBe('common.invalid_choice');
    expect(user('u_002').status).toBe('active');
  });
  it('reports.setStatus with an unknown status is a validation error', async () => {
    devSignInAs('admin');
    const before = getDb().reports.find((r) => r.id === 'r_002')?.status;
    expect((await fails(api().reports.setStatus('r_002', 'whatever' as never, 'x'))).fields?.status?.key).toBe('common.invalid_choice');
    expect(getDb().reports.find((r) => r.id === 'r_002')?.status).toBe(before);
  });
  it('config.set: unknown keys and wrong value types are rejected, with no audit line', async () => {
    devSignInAs('admin');
    const audits = getDb().audit.length;
    expect((await fails(api().config.set('unknown_key' as never, 1 as never))).kind).toBe('validation');
    expect((await fails(api().config.set('coach_enabled', 'yes' as never))).kind).toBe('validation');
    expect((await fails(api().config.set('min_app_version', 2 as never))).kind).toBe('validation');
    expect(getDb().audit.length).toBe(audits);
    expect(getDb().config).not.toHaveProperty('unknown_key');
    expect((await api().config.set('coach_enabled', false)).coach_enabled).toBe(false);
  });
});

describe('Q2: routines only use exercises from the exercise list', () => {
  const input = (): ProgramInput => {
    const p = getDb().programs.find((x) => x.id === 'full_body_3day');
    if (!p) throw new Error('seed');
    return structuredClone({ ...p, weeks: p.weeks ?? null });
  };
  it('create and update reject an unknown exercise_id at that row', async () => {
    devSignInAs('admin');
    const i = input();
    i.routines[0].exercises[1].exercise_id = 'no_such_exercise';
    for (const e of [await fails(api().programs.update('full_body_3day', i)), await fails(api().programs.create({ ...i, name: 'Plan B' }))]) {
      expect(e.kind).toBe('validation');
      expect(e.fields?.['routines.0.exercises.1.exercise_id']?.key).toBe('programs.validation.unknown_exercise');
    }
  });
  it('publish rejects a stored program whose exercise has gone', async () => {
    devSignInAs('admin');
    await api().programs.unpublish('full_body_3day');
    const p = getDb().programs.find((x) => x.id === 'full_body_3day');
    if (!p) throw new Error('seed');
    p.routines[0].exercises[0].exercise_id = 'deleted_exercise';
    expect((await fails(api().programs.publish('full_body_3day'))).fields?.['routines.0.exercises.0.exercise_id']?.key).toBe('programs.validation.unknown_exercise');
    expect(p.status).toBe('draft');
  });
});

describe('Q10: GLB version numbers are never reused', () => {
  it('after deleting draft v2 the next upload is v3', async () => {
    devSignInAs('admin');
    const first = await api().anatomy.uploadGlb('male', glbTestFile('male', 'valid'));
    expect(first.version).toBe(2);
    await api().anatomy.deleteDraft('male', 2);
    const next = await api().anatomy.uploadGlb('male', glbTestFile('male', 'valid'));
    expect(next.version).toBe(3);
    expect((await api().anatomy.models()).male.versions.map((v) => v.version)).toEqual([1, 3]);
  });
});

describe('Q9: Review tools "Sign in as" refuses a suspended account', () => {
  it('throws the sign-in form\'s suspended message and leaves the session alone', () => {
    devSignInAs('admin');
    user('u_024').status = 'suspended';
    expect(staffSuspended('support')).toBe(true);
    expect(() => devSignInAs('support')).toThrow(ApiError);
    expect(readSession()?.role).toBe('admin');
  });
});
