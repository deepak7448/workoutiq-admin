import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ProgramEditorScreen } from '@/features/programs/components/ProgramEditorScreen';
import { ProgramsScreen } from '@/features/programs/components/ProgramsScreen';
import { editorReducer, initEditor, routineMinutes, toInput, validateDraft } from '@/features/programs/lib/draft';
import { t } from '@/shared/copy';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { getApi } from '@/shared/lib/api';
import { blankExercise } from '@/shared/lib/domain/content';
import type { StaffRole } from '@/shared/types/data';
import { setMode } from './fake-api/connection';
import { devSignInAs } from './fake-api/server';
import { nav } from './helpers/next';
import { rangeText } from './helpers/pages';

const N_PROGRAMS = 13;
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
    await user.selectOptions(screen.getByLabelText(t('programs.filter_status')), 'draft');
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

    // Add with nothing chosen says what to do
    await user.click(screen.getByRole('button', { name: t('programs.fields.add_exercise_to', { name: '1' }) }));
    expect(screen.getAllByText(t('programs.validation.choose_exercise')).length).toBeGreaterThan(0);

    await user.type(name, 'My new plan');
    await user.selectOptions(screen.getByLabelText(/^Level/), 'beginner');
    const days = screen.getByLabelText(/^Days a week/);
    await user.clear(days);
    await user.type(days, '1');
    await user.type(screen.getByLabelText(/^Routine name/), 'Day A');
    await user.selectOptions(screen.getByLabelText(t('programs.fields.add_exercise')), 'flat_bench_press');
    await user.click(screen.getByRole('button', { name: t('programs.fields.add_exercise_to', { name: 'Day A' }) }));
    expect(screen.getByRole('rowheader', { name: 'Flat bench press' })).toBeInTheDocument();
    // out-of-range sets are caught before sending
    const sets = screen.getByLabelText(`${t('programs.fields.sets')}, Flat bench press`);
    await user.clear(sets);
    await user.type(sets, '0');
    expect(await screen.findAllByText(t('programs.validation.sets_range'))).not.toHaveLength(0);
    await user.clear(sets);
    await user.type(sets, '4');
    await user.selectOptions(screen.getByLabelText(t('programs.fields.day_mon')), 'r1');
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
    await user.selectOptions(screen.getByLabelText(t('programs.fields.day_mon')), '');
    await user.click(screen.getByRole('button', { name: t('common.save') }));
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
    await user.click(await screen.findByRole('button', { name: t('common.publish') }));
    expect(screen.getByText(t('programs.validation.draft_exercise', { name: 'Draft move' })).closest('[role="alert"]')).not.toBeNull();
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
    await user.click(screen.getByRole('button', { name: t('common.save') }));
    expect(await screen.findByText(t('toast.save_error_offline'))).toBeInTheDocument();
    expect(name).toHaveValue('Full body, 3 days X');
  });
});

describe('program draft rules', () => {
  it('removing a routine clears its schedule days; numbers are validated (NaN, ranges)', () => {
    let s = initEditor(null);
    s = editorReducer(s, { type: 'add_routine' });
    s = editorReducer(s, { type: 'day', index: 0, routineId: 'r2' });
    s = editorReducer(s, { type: 'remove_routine', ri: 1 });
    expect(s.draft.schedule[0].routine_id).toBeNull();
    expect(s.dirty).toBe(true);
    s = editorReducer(s, { type: 'add_exercise', ri: 0, ex: { id: 'x', name: 'X', draft: false, sets: 3, reps: '8', rest: 60 } });
    s = editorReducer(s, { type: 'row', ri: 0, ei: 0, field: 'rest_s', value: 'abc' });
    s = editorReducer(s, { type: 'set', field: 'weeks', value: '99' });
    const er = validateDraft(s.draft);
    expect(er['routines[0].exercises[0].rest_s']?.key).toBe('programs.validation.rest_range');
    expect(er.weeks?.key).toBe('programs.validation.weeks_range');
    expect(routineMinutes(s.draft.routines[0])).toBe(5);
    expect(toInput({ ...s.draft, weeks: '' }).weeks).toBeNull();
  });
});
