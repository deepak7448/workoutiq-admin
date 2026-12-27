import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ProgramEditorScreen } from '@/features/programs/components/ProgramEditorScreen';
import { ProgramsScreen } from '@/features/programs/components/ProgramsScreen';
import { editorReducer, initEditor, routineMinutes, toInput, validateDraft } from '@/features/programs/lib/draft';
import { t, tn } from '@/shared/copy';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { getApi } from '@/shared/lib/api';
import { blankExercise } from '@/shared/lib/domain/content';
import type { StaffRole } from '@/shared/types/data';
import { setMode } from './fake-api/connection';
import { devSignInAs } from './fake-api/server';
import { nav } from './helpers/next';
import { choose } from './helpers/choose';
import { pickOption } from './helpers/picker';
import { rangeText } from './helpers/pages';

const N_PROGRAMS = 14;
const show = (path: string, ui: React.ReactNode, role: StaffRole = 'admin') => {
  devSignInAs(role);
  nav.path = path;
  return render(<Providers><AdminShell>{ui}</AdminShell></Providers>);
};
const main = () => screen.getByRole('main');

/** A one-routine draft program through the API (seed programs are all published). */
async function draftProgram(exerciseId = 'flat_bench_press') {
  devSignInAs('admin');
  return getApi().programs.create({
    name: 'Test plan', category_id: 'full_body', level: 'beginner', weeks: null, days_per_week: 1, access: 'free', description: '',
    schedule: [{ day: 'mon', routine_id: 'r1' }, ...(['tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const).map((day) => ({ day, routine_id: null }))],
    routines: [{ id: 'r1', name: 'Day A', focus: '', estimated_minutes: 0, exercises: [{ exercise_id: exerciseId, sets: 3, reps: '8', rest_s: 90, notes: null }] }],
  });
}

describe('programs list', () => {
  it('loading, then rows; search (debounced) filters and the empty state clears filters', async () => {
    const user = userEvent.setup();
    show('/programs', <ProgramsScreen />);
    expect(await screen.findByText(rangeText(N_PROGRAMS))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Full body, 3 days' })).toHaveAttribute('href', '/programs/full_body_3day');
    await user.type(screen.getByLabelText(t('programs.search_label')), 'upper');
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Full body, 3 days' })).toBeNull());
    expect(screen.getByText(/^1–\d+ of \d+$/)).not.toHaveTextContent(`of ${N_PROGRAMS}`);
    await user.clear(screen.getByLabelText(t('programs.search_label')));
    await user.type(screen.getByLabelText(t('programs.search_label')), 'zzz-nothing');
    expect(await screen.findByText(t('programs.empty_title'))).toBeInTheDocument();
    // the toolbar and the empty state both offer it (as in the prototype)
    await user.click(screen.getAllByRole('button', { name: t('programs.empty_action') })[1]);
    expect(await screen.findByText(rangeText(N_PROGRAMS))).toBeInTheDocument();
  });
  it('filters by status', async () => {
    await draftProgram();
    const user = userEvent.setup();
    show('/programs', <ProgramsScreen />);
    await screen.findByText(rangeText(N_PROGRAMS + 1));
    await choose(user, screen.getByRole('combobox', { name: t('programs.filter_status') }), t('common.draft_tag'));
    expect(await screen.findByText(rangeText(1))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Test plan' })).toBeInTheDocument();
  });
  it('offline: the area error with Retry', async () => {
    setMode('offline');
    show('/programs', <ProgramsScreen />);
    expect(await screen.findByText(t('programs.error_offline'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('common.retry') })).toBeInTheDocument();
  });
  it.each<[StaffRole, boolean]>([['admin', true], ['content_editor', true], ['support', false]])('%s: Add program shown = %s', async (role, canAdd) => {
    show('/programs', <ProgramsScreen />, role);
    await screen.findByText(rangeText(N_PROGRAMS));
    expect(screen.queryByRole('button', { name: t('programs.add') }) !== null).toBe(canAdd);
    expect(screen.queryByText(t('access.no_create', { items: t('access.area_items.programs') })) !== null).toBe(!canAdd);
  });
});

describe('program editor', () => {
  it('support: /programs/new shows the no-create note; an existing program is read only', async () => {
    const { unmount } = show('/programs/new', <ProgramEditorScreen id={null} />, 'support');
    expect(screen.getByText(t('access.no_create', { items: t('access.area_items.programs') }))).toBeInTheDocument();
    unmount();
    show('/programs/full_body_3day', <ProgramEditorScreen id="full_body_3day" />, 'support');
    expect(await screen.findByRole('heading', { level: 1, name: 'Full body, 3 days' })).toBeInTheDocument();
    expect(screen.getByText(t('common.read_only_note'))).toBeInTheDocument();
    expect(within(main()).queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: t('common.save') })).toBeNull();
    expect(screen.getAllByText(t('nutrition.estimate_tag')).length).toBeGreaterThan(0);
  });
  it('unknown id: not-found message with a way back', async () => {
    show('/programs/nope', <ProgramEditorScreen id="nope" />);
    expect(await screen.findByText(t('programs.not_found'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t('programs.back_to_list') })).toHaveAttribute('href', '/programs');
  });
  it('new: empty submit shows the summary + toast; a valid draft saves and opens its page', async () => {
    const user = userEvent.setup();
    show('/programs/new', <ProgramEditorScreen id={null} />, 'content_editor');
    const name = await screen.findByLabelText(/^Name/);
    await user.click(screen.getByRole('button', { name: t('common.save_draft') }));
    expect(await screen.findByText(t('common.error_summary_title'))).toBeInTheDocument();
    expect(screen.getAllByText(t('programs.validation.name_required')).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/fields need attention/));
    expect(name).toHaveFocus();

    await user.type(name, 'My new plan');
    await choose(user, screen.getByRole('combobox', { name: /^Level/ }), 'Beginner');
    const days = screen.getByLabelText(/^Days a week/);
    await user.clear(days);
    await user.type(days, '1');
    await user.type(screen.getByLabelText(/^Routine name/), 'Day A');
    // Add exercise shows the picker, which searches the server; a pick adds the row with the exercise's recommended numbers
    await user.click(screen.getByRole('button', { name: t('programs.fields.add_exercise') }));
    await pickOption(user, screen.getByRole('combobox', { name: t('programs.fields.add_exercise_to', { name: 'Day A' }) }), 'bench', 'Flat bench press');
    expect(screen.getByRole('rowheader', { name: 'Flat bench press' })).toBeInTheDocument();
    // out-of-range sets are caught before sending
    const sets = screen.getByLabelText(`${t('programs.fields.sets')}, Flat bench press`);
    await user.clear(sets);
    await user.type(sets, '0');
    expect(await screen.findAllByText(t('programs.validation.sets_range'))).not.toHaveLength(0);
    await user.clear(sets);
    await user.type(sets, '4');
    await choose(user, screen.getByRole('combobox', { name: t('programs.fields.day_name_mon') }), 'Day A');
    await user.click(screen.getByRole('button', { name: t('common.save_draft') }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/programs/my_new_plan'));
    expect(await screen.findByText(t('programs.toast_saved'))).toBeInTheDocument();
    const saved = await getApi().programs.get('my_new_plan');
    expect(saved).toMatchObject({ status: 'draft', days_per_week: 1 });
    expect(saved.routines[0].exercises[0]).toMatchObject({ exercise_id: 'flat_bench_press', sets: 4 });
  });
  it('schedule mismatch is reported on the schedule', async () => {
    const user = userEvent.setup();
    show('/programs/full_body_3day', <ProgramEditorScreen id="full_body_3day" />);
    await screen.findByRole('heading', { level: 1, name: t('programs.edit_title', { name: 'Full body, 3 days' }) });
    await choose(user, screen.getByRole('combobox', { name: t('programs.fields.day_name_mon') }), t('programs.fields.rest_day'));
    await user.click(screen.getByRole('button', { name: t('common.save_changes') }));
    expect(await screen.findAllByText(t('programs.validation.schedule_mismatch', { n: 2, days: 3 }))).not.toHaveLength(0);
  });
  it('Move to draft and Delete sit in the page header, level with the title', async () => {
    show('/programs/full_body_3day', <ProgramEditorScreen id="full_body_3day" />);
    const h1 = await screen.findByRole('heading', { level: 1, name: t('programs.edit_title', { name: 'Full body, 3 days' }) });
    const header = h1.closest('header');
    if (!header) throw new Error('no page header');
    expect(within(header).getByRole('button', { name: t('programs.unpublish') }).closest('form')).toBeNull();
    expect(within(header).getByRole('button', { name: t('common.delete') }).closest('form')).toBeNull();
  });
  it('publish: confirm dialog, then Published', async () => {
    const p = await draftProgram();
    const user = userEvent.setup();
    show(`/programs/${p.id}`, <ProgramEditorScreen id={p.id} />, 'content_editor');
    await user.click(await screen.findByRole('button', { name: t('common.publish') }));
    const dlg = await screen.findByRole('dialog', { name: t('programs.publish_title', { name: 'Test plan' }) });
    await user.click(within(dlg).getByRole('button', { name: t('programs.publish_confirm') }));
    expect(await screen.findByText(t('programs.toast_published'))).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('button', { name: t('common.publish') })).toBeNull());
    expect((await getApi().programs.get(p.id)).status).toBe('published');
  });
  it('publish is blocked while an exercise is a draft, and after unsaved edits', async () => {
    devSignInAs('admin');
    const ex = await getApi().exercises.create({ ...blankExercise(), name: 'Draft move', slug: 'draft-move', category: 'chest', difficulty: 'beginner', exercise_type: 'compound' });
    const p = await draftProgram(ex.id);
    const user = userEvent.setup();
    show(`/programs/${p.id}`, <ProgramEditorScreen id={p.id} />);
    // the server refuses it (409 draft_exercise); the reason is the line above the form
    await user.click(await screen.findByRole('button', { name: t('common.publish') }));
    await user.click(await screen.findByRole('button', { name: t('programs.publish_confirm') }));
    expect((await screen.findByText(t('programs.validation.draft_exercise', { name: 'Draft move' }))).closest('[role="alert"]')).not.toBeNull();
    await user.type(screen.getByLabelText(/^Name/), ' 2');
    await user.click(screen.getByRole('button', { name: t('common.publish') }));
    expect(screen.getByText(t('common.publish_save_first'))).toBeInTheDocument();
  });
  it('offline save keeps the edits and shows one error toast', async () => {
    const user = userEvent.setup();
    show('/programs/full_body_3day', <ProgramEditorScreen id="full_body_3day" />);
    const name = await screen.findByLabelText(/^Name/);
    await user.type(name, ' X');
    setMode('offline');
    await user.click(screen.getByRole('button', { name: t('common.save_changes') }));
    expect(await screen.findByText(t('toast.save_error_offline'))).toBeInTheDocument();
    expect(name).toHaveValue('Full body, 3 days X');
  });
});

describe('program editor layout (user mockup 2026-12-26)', () => {
  const openEditor = async () => {
    show('/programs/full_body_3day', <ProgramEditorScreen id="full_body_3day" />);
    await screen.findByRole('heading', { level: 1, name: t('programs.edit_title', { name: 'Full body, 3 days' }) });
  };
  const toggle = (name: string) => screen.getByRole('button', { name });

  it('a schedule tile sets the day: highlighted with a routine, plain on Rest, and saved', async () => {
    const user = userEvent.setup();
    await openEditor();
    expect(screen.getByText(t('programs.edit_lead'))).toBeInTheDocument();
    const tue = screen.getByRole('combobox', { name: t('programs.fields.day_name_tue') });
    expect(tue).toHaveTextContent(t('programs.fields.rest_day'));
    expect(tue).not.toHaveClass('is-on');
    await choose(user, tue, 'Full body B');
    expect(tue).toHaveTextContent('Full body B');
    expect(tue).toHaveClass('is-on');
    // four training days now: match Days a week, then save
    const days = screen.getByLabelText(/^Days a week/);
    await user.clear(days);
    await user.type(days, '4');
    await user.click(screen.getByRole('button', { name: t('common.save_changes') }));
    expect(await screen.findByText(t('programs.toast_saved'))).toBeInTheDocument();
    expect((await getApi().programs.get('full_body_3day')).schedule[1]).toEqual({ day: 'tue', routine_id: 'fb_b' });
  });

  it('routines are an accordion: the first open, the others closed with their exercise count', async () => {
    const user = userEvent.setup();
    await openEditor();
    expect(toggle('Full body A')).toHaveAttribute('aria-expanded', 'true');
    expect(toggle('Full body B')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText(tn('programs.fields.exercise_count', 6), { selector: '[data-routine="1"] span' })).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Full body B' })).toBeNull();
    await user.click(toggle('Full body B'));
    expect(toggle('Full body B')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('table', { name: 'Full body B' })).toBeInTheDocument();
    await user.click(toggle('Full body A'));
    expect(toggle('Full body A')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('table', { name: 'Full body A' })).toBeNull();
    // the name stays editable in the closed row's head
    expect(document.getElementById('f-routines-0-name')).toHaveAccessibleName(t('programs.fields.routine_name'));
    // the minutes are labelled an estimate on every row (screen-reader text and tooltip)
    for (const sr of screen.getAllByText(t('programs.fields.minutes_estimate_sr', { n: 40 }))) expect(sr).toHaveClass('sr-only');
    expect(screen.getByText(t('programs.fields.minutes_estimate', { n: 40 }), { selector: '[data-routine="0"] span' }).parentElement)
      .toHaveAttribute('title', t('programs.fields.routine_minutes_helper'));
    expect(screen.getAllByText(/^Estimated \d+ min$/)).toHaveLength(3);
  });

  it('rows show the exercise names, not ids; Remove deletes the row', async () => {
    const user = userEvent.setup();
    await openEditor();
    const table = screen.getByRole('table', { name: 'Full body A' });
    expect(within(table).getByRole('rowheader', { name: 'Barbell squat' })).toBeInTheDocument();
    expect(within(table).queryByText('barbell_squat')).toBeNull();
    expect(screen.getByRole('heading', { level: 4, name: t('programs.fields.exercises_heading', { n: 5 }) })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t('programs.fields.remove_exercise', { name: 'Barbell squat' }) }));
    expect(within(table).queryByRole('rowheader', { name: 'Barbell squat' })).toBeNull();
    expect(screen.getByRole('heading', { level: 4, name: t('programs.fields.exercises_heading', { n: 4 }) })).toBeInTheDocument();
  });

  it('Duplicate routine adds an open copy after it, with its exercises, and it saves', async () => {
    const user = userEvent.setup();
    await openEditor();
    await user.click(screen.getByRole('button', { name: t('programs.fields.duplicate_routine', { name: 'Full body A' }) }));
    const copyName = t('programs.fields.routine_copy_name', { name: 'Full body A' });
    const name = document.getElementById('f-routines-1-name');
    expect(name).toHaveValue(copyName);
    expect(name).toHaveFocus();
    expect(toggle(copyName)).toHaveAttribute('aria-expanded', 'true');
    expect(within(screen.getByRole('table', { name: copyName })).getAllByRole('rowheader').map((h) => h.textContent))
      .toEqual(['Barbell squat', 'Flat bench press', 'Barbell row', 'Lateral raise', 'Plank']);
    await user.click(screen.getByRole('button', { name: t('common.save_changes') }));
    expect(await screen.findByText(t('programs.toast_saved'))).toBeInTheDocument();
    const saved = await getApi().programs.get('full_body_3day');
    expect(saved.routines.map((r) => r.name)).toEqual(['Full body A', copyName, 'Full body B', 'Full body C']);
    expect(saved.routines[1].exercises.map((e) => e.exercise_id)).toEqual(saved.routines[0].exercises.map((e) => e.exercise_id));
  });

  it('the name is edited in the head, even closed; its error sits under the head and Save focuses it', async () => {
    const user = userEvent.setup();
    await openEditor();
    expect(toggle('Full body B')).toHaveAttribute('aria-expanded', 'false');
    const name = document.getElementById('f-routines-1-name');
    if (!name) throw new Error('no routine name field');
    await user.clear(name);
    await user.click(screen.getByRole('button', { name: t('common.save_changes') }));
    expect(name).toHaveFocus();
    expect(name).toHaveAccessibleDescription(t('programs.validation.routine_name_required'));
    expect(toggle('2')).toHaveAttribute('aria-expanded', 'false'); // a name error alone doesn't open the row
  });

  it('Add exercise shows and focuses the picker; Escape hides it and returns focus', async () => {
    const user = userEvent.setup();
    await openEditor();
    const add = screen.getByRole('button', { name: t('programs.fields.add_exercise') });
    expect(screen.queryByRole('combobox', { name: t('programs.fields.add_exercise_to', { name: 'Full body A' }) })).toBeNull();
    await user.click(add);
    expect(add).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('combobox', { name: t('programs.fields.add_exercise_to', { name: 'Full body A' }) })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('combobox', { name: t('programs.fields.add_exercise_to', { name: 'Full body A' }) })).toBeNull();
    expect(add).toHaveFocus();
  });

  it('the page is compact: no visible required legend (kept for screen readers)', async () => {
    await openEditor();
    expect(screen.getByText(t('common.required_legend'))).toHaveClass('sr-only');
  });
});

describe('program draft rules', () => {
  it('the save payload keeps its shape: ids only, no names, new routines by place', async () => {
    devSignInAs('admin');
    const p = await getApi().programs.get('full_body_3day');
    let s = initEditor(p);
    s = editorReducer(s, { type: 'duplicate_routine', ri: 0, name: 'Copy' });
    const input = toInput(s.draft);
    expect(Object.keys(input).sort()).toEqual(['access', 'category_id', 'days_per_week', 'description', 'level', 'name', 'routines', 'schedule', 'weeks']);
    expect(Object.keys(input.routines[0]).sort()).toEqual(['estimated_minutes', 'exercises', 'focus', 'id', 'name']);
    expect(Object.keys(input.routines[0].exercises[0]).sort()).toEqual(['exercise_id', 'notes', 'reps', 'rest_s', 'sets']);
    expect(input.routines[1]).toMatchObject({ id: null, name: 'Copy' });
    expect(input.schedule[0]).toEqual({ day: 'mon', routine_id: 'fb_a' });
  });
  it('removing a routine clears its schedule days; numbers are validated (NaN, ranges)', () => {
    let s = initEditor(null);
    s = editorReducer(s, { type: 'add_routine' });
    s = editorReducer(s, { type: 'day', index: 0, routineId: 'r2' });
    s = editorReducer(s, { type: 'remove_routine', ri: 1 });
    expect(s.draft.schedule[0].routine_id).toBeNull();
    expect(s.dirty).toBe(true);
    s = editorReducer(s, { type: 'add_exercise', ri: 0, ex: { id: 'x', name: 'X', sets: 3, reps: '8', rest: 60 } });
    s = editorReducer(s, { type: 'row', ri: 0, ei: 0, field: 'rest_s', value: 'abc' });
    s = editorReducer(s, { type: 'set', field: 'weeks', value: '99' });
    const er = validateDraft(s.draft);
    expect(er['routines[0].exercises[0].rest_s']?.key).toBe('programs.validation.rest_range');
    expect(er.weeks?.key).toBe('programs.validation.weeks_range');
    expect(routineMinutes(s.draft.routines[0])).toBe(5);
    expect(toInput({ ...s.draft, weeks: '' }).weeks).toBeNull();
  });
});
