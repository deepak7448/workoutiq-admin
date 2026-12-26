/* Mock API rules added in the review round: program Move to draft / Delete (RBAC, Featured block, audit), program
   row ranges enforced by the API like the form, food servings keeping their provenance on save, muscle group
   rename / delete (custom + empty only), the exercises list `muscle` filter behind Exercises ?muscle=, and the list
   filters and 409s the pickers rely on. */
import { describe, expect, it } from 'vitest';
import { initFood, toFoodInput } from '@/features/nutrition/lib/foodDraft';
import { getApi, ApiError } from '@/shared/lib/api';
import type { ProgramInput } from '@/shared/lib/domain/content';
import { devSignInAs } from './fake-api/server';
import { getDb } from './fake-api/store';

const api = () => getApi();
async function fails(p: Promise<unknown>): Promise<ApiError> {
  try { await p; } catch (e) { if (e instanceof ApiError) return e; throw e; }
  throw new Error('expected the call to fail');
}
const programInput = (id: string): ProgramInput => {
  const p = getDb().programs.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return structuredClone({ ...p, weeks: p.weeks ?? null });
};

describe('programs: Move to draft and Delete', () => {
  it('Move to draft: published -> draft, audited; Publish puts it back', async () => {
    devSignInAs('admin');
    const p = await api().programs.unpublish('full_body_3day');
    expect(p.status).toBe('draft');
    expect(getDb().audit.at(-1)).toMatchObject({ action: 'program.unpublish', target: { type: 'program', id: 'full_body_3day' } });
    expect((await api().programs.publish('full_body_3day')).status).toBe('published');
  });
  it('a live or scheduled Home program slot blocks both, with the featured entry in the error', async () => {
    devSignInAs('admin');
    const e1 = await fails(api().programs.unpublish('upper_lower_4day'));
    expect(e1.kind).toBe('conflict');
    expect(e1.msg?.key).toBe('programs.featured_blocked');
    expect(e1.details?.featured).toMatchObject({ slot: 'home_program', item_id: 'upper_lower_4day' });
    const e2 = await fails(api().programs.delete('beginner_3day')); // scheduled, not live yet: still blocked
    expect(e2.msg?.key).toBe('programs.featured_blocked');
    expect(getDb().programs.some((p) => p.id === 'beginner_3day')).toBe(true);
  });
  it('Delete removes it and writes the audit line with its name', async () => {
    devSignInAs('content_editor');
    await api().programs.delete('full_body_3day');
    expect(getDb().programs.some((p) => p.id === 'full_body_3day')).toBe(false);
    expect(getDb().audit.at(-1)).toMatchObject({ action: 'program.delete', target: { id: 'full_body_3day', name: 'Full body, 3 days' } });
    expect((await fails(api().programs.get('full_body_3day'))).kind).toBe('not_found');
  });
  it('RBAC: support (view only) can do neither', async () => {
    devSignInAs('support');
    expect((await fails(api().programs.unpublish('full_body_3day'))).kind).toBe('forbidden');
    expect((await fails(api().programs.delete('full_body_3day'))).kind).toBe('forbidden');
    expect(getDb().programs.find((p) => p.id === 'full_body_3day')?.status).toBe('published');
  });
});

describe('programs: the API enforces the row ranges the form checks (shared validateProgram)', () => {
  it.each([
    ['sets 0', (i: ProgramInput) => { i.routines[0].exercises[0].sets = 0; }, 'routines[0].exercises[0].sets'],
    ['sets 11', (i: ProgramInput) => { i.routines[0].exercises[0].sets = 11; }, 'routines[0].exercises[0].sets'],
    ['sets 2.5', (i: ProgramInput) => { i.routines[0].exercises[0].sets = 2.5; }, 'routines[0].exercises[0].sets'],
    ['reps empty', (i: ProgramInput) => { i.routines[0].exercises[0].reps = '  '; }, 'routines[0].exercises[0].reps'],
    ['rest -1', (i: ProgramInput) => { i.routines[0].exercises[0].rest_s = -1; }, 'routines[0].exercises[0].rest_s'],
    ['rest 601', (i: ProgramInput) => { i.routines[0].exercises[0].rest_s = 601; }, 'routines[0].exercises[0].rest_s'],
    ['weeks 0', (i: ProgramInput) => { i.weeks = 0; }, 'weeks'],
    ['weeks 53', (i: ProgramInput) => { i.weeks = 53; }, 'weeks'],
  ])('%s is a validation error and nothing is saved', async (_name, mutate, field) => {
    devSignInAs('admin');
    const input = programInput('full_body_3day');
    const before = JSON.stringify(getDb().programs.find((p) => p.id === 'full_body_3day'));
    mutate(input);
    const e = await fails(api().programs.update('full_body_3day', input));
    expect(e.kind).toBe('validation');
    expect(Object.keys(e.fields ?? {})).toContain(field);
    expect(JSON.stringify(getDb().programs.find((p) => p.id === 'full_body_3day'))).toBe(before);
    expect((await fails(api().programs.create({ ...input, name: 'New plan' }))).kind).toBe('validation');
  });
  it('in-range values (and empty weeks) still save', async () => {
    devSignInAs('admin');
    const input = programInput('full_body_3day');
    Object.assign(input.routines[0].exercises[0], { sets: 10, rest_s: 600, reps: '8–12' });
    input.weeks = null;
    expect((await api().programs.update('full_body_3day', input)).routines[0].exercises[0]).toMatchObject({ sets: 10, rest_s: 600 });
  });
});

describe('foods: a save keeps the servings it was given', () => {
  it('a seed food saved unchanged round-trips exactly (servings keep approx / basis / flag)', async () => {
    devSignInAs('admin');
    const before = structuredClone(getDb().foods.find((f) => f.id === 'paneer'));
    expect(before?.portions.some((p) => p.flag)).toBe(true);
    const input = toFoodInput(initFood({ food: before ?? null, gramsLabel: 'Grams' }).draft);
    const saved = await api().foods.update('paneer', input);
    expect(saved).toEqual(before);
  });
  it('a serving whose grams were edited drops the provenance that described the old weight', async () => {
    devSignInAs('admin');
    const food = getDb().foods.find((f) => f.id === 'paneer') ?? null;
    const draft = initFood({ food, gramsLabel: 'Grams' }).draft;
    const i = draft.portions.findIndex((p) => p.meta?.basis);
    draft.portions[i] = { ...draft.portions[i], grams: '20' };
    const saved = await api().foods.update('paneer', toFoodInput(draft));
    expect(saved.portions[i]).toEqual({ id: draft.portions[i].id, label: draft.portions[i].label, grams: 20 });
  });
  it('malformed provenance from the client is dropped, not stored', async () => {
    devSignInAs('admin');
    const food = getDb().foods.find((f) => f.id === 'paneer') ?? null;
    const input = toFoodInput(initFood({ food, gramsLabel: 'Grams' }).draft);
    Object.assign(input.portions[0], { approx: 'yes', basis: 42, flag: 'x'.repeat(5000) });
    const saved = await api().foods.update('paneer', input);
    expect(saved.portions[0]).not.toHaveProperty('basis');
    expect(saved.portions[0]).not.toHaveProperty('flag');
    expect(saved.portions[0]).not.toHaveProperty('approx');
  });
});

describe('muscle groups: rename any, delete an empty custom one only', () => {
  it('groups say which are custom; rename checks the name and audits', async () => {
    devSignInAs('content_editor');
    const groups = await api().muscles.groups();
    expect(groups.every((g) => g.custom === false)).toBe(true);
    expect((await fails(api().muscles.renameGroup('chest', ' '))).fields?.name?.key).toBe('muscles.group_validation_name_required');
    expect((await fails(api().muscles.renameGroup('chest', 'back'))).fields?.name?.key).toBe('muscles.group_validation_name_taken');
    expect((await fails(api().muscles.renameGroup('chest', 'x'.repeat(61)))).fields?.name).toEqual({ key: 'errors.too_long', params: { max: 60 } });
    expect((await api().muscles.renameGroup('chest', 'Chest & pecs')).display_name).toBe('Chest & pecs');
    expect(getDb().audit.at(-1)).toMatchObject({ action: 'muscle_group.edit', target: { id: 'chest' } });
  });
  it('delete: built-in and non-empty groups are blocked; an empty custom group goes, audited', async () => {
    devSignInAs('admin');
    expect((await fails(api().muscles.deleteGroup('chest'))).msg?.key).toBe('muscles.group_delete_builtin');
    const g = await api().muscles.createGroup('Grip', 99);
    expect(g.custom).toBe(true);
    const m = getDb().muscles[0];
    getDb().muscles[0] = { ...m, group: g.id };
    const busy = await fails(api().muscles.deleteGroup(g.id));
    expect(busy.msg).toMatchObject({ key: 'muscles.group_delete_not_empty', count: 1 });
    getDb().muscles[0] = m;
    await api().muscles.deleteGroup(g.id);
    expect(getDb().groups.some((x) => x.id === g.id)).toBe(false);
    expect(getDb().audit.at(-1)).toMatchObject({ action: 'muscle_group.delete', target: { id: g.id, name: 'Grip' } });
  });
  it('RBAC: support can neither rename nor delete', async () => {
    devSignInAs('support');
    expect((await fails(api().muscles.renameGroup('chest', 'Pecs'))).kind).toBe('forbidden');
    expect((await fails(api().muscles.deleteGroup('chest'))).kind).toBe('forbidden');
  });
});

describe('exercises list `muscle` filter (Exercises ?muscle=)', () => {
  it('lists the exercises mapping the muscle (either role); the server sends one page', async () => {
    devSignInAs('support');
    const page = await api().exercises.list({ filters: { muscle: 'pectoralis_major_sternal' } });
    const mapped = new Set(getDb().exm.filter((x) => x.muscle_id === 'pectoralis_major_sternal').map((x) => x.exercise_id));
    expect(page.total).toBe(mapped.size);
    expect(page.items.map((e) => e.id)).toContain('flat_bench_press');
    expect(page.items.every((e) => mapped.has(e.id))).toBe(true);
  });
});

describe('lists the pickers and screens page through (no whole-list calls)', () => {
  it('featured: by slot, newest start first, with item names; slot + item_id answer "is this item featured?"', async () => {
    devSignInAs('support');
    const all = await api().featured.list();
    expect(all.total).toBe(4);
    expect(all.items.filter((f) => f.slot === 'home_program').map((f) => f.id)).toEqual(['f_002', 'f_001']);
    expect(all.items.find((f) => f.id === 'f_003')?.item_name).toBe('Face pull');
    const food = await api().featured.list({ filters: { slot: 'nutrition_food', item_id: 'moong_sprouts' }, limit: 1 });
    expect(food.items.map((f) => f.id)).toEqual(['f_004']);
    expect((await api().featured.list({ filters: { slot: 'nutrition_food', item_id: 'paneer' } })).total).toBe(0);
  });
  it('featured: taken dates are a 409 overlap carrying the clashing entry and its name', async () => {
    devSignInAs('admin');
    const e = await fails(api().featured.create({ slot: 'home_program', item_id: 'full_body_3day', start: '2026-12-10', end: '2026-12-12' }));
    expect(e.kind).toBe('conflict');
    expect(e.details).toMatchObject({ reason: 'overlap', clash: 'f_001', featured: { id: 'f_001', item_name: expect.any(String) } });
  });
  it('foods: a taken name (case-insensitive) is 422 display_name already_used', async () => {
    devSignInAs('admin');
    const paneer = getDb().foods.find((f) => f.id === 'paneer');
    if (!paneer) throw new Error('paneer');
    const input = { ...toFoodInput(initFood({ food: paneer, gramsLabel: 'Grams' }).draft), display_name: paneer.display_name.toUpperCase() };
    const e = await fails(api().foods.create(input));
    expect(e.kind).toBe('validation');
    expect(e.fields?.display_name?.key).toBe('errors.already_used');
    expect((await api().foods.update('paneer', input)).id).toBe('paneer'); // its own name is free
  });
  it('muscle groups say how many muscles they hold', async () => {
    devSignInAs('support');
    const groups = await api().muscles.groups();
    for (const g of groups) expect(g.muscles).toBe(getDb().muscles.filter((m) => m.group === g.id).length);
    expect(groups.reduce((n, g) => n + g.muscles, 0)).toBe(getDb().muscles.length);
  });
});
