import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { ExerciseEditor } from '@/features/exercises/components/ExerciseEditor';
import { ExercisesScreen } from '@/features/exercises/components/ExercisesScreen';
import { mediaSummary, typeOptions } from '@/features/exercises/lib/options';
import { sortedErrors } from '@/features/exercises/lib/form';
import { t, tn } from '@/shared/copy';
import { EXERCISE_TYPES, exerciseToInput, validateExercise } from '@/shared/lib/domain/content';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { getApi } from '@/shared/lib/api';
import type { StaffRole } from '@/shared/types/data';
import { setMode } from './fake-api/connection';
import { devSignInAs } from './fake-api/server';
import { getDb } from './fake-api/store';
import { EXERCISES } from './fake-api/data';
import { nav } from './helpers/next';
import { rangeText } from './helpers/pages';
import { choose } from './helpers/choose';

const N = EXERCISES.length;
const show = (path: string, ui: ReactNode, role: StaffRole = 'admin') => {
  devSignInAs(role);
  nav.path = path;
  return render(<Providers><AdminShell>{ui}</AdminShell></Providers>);
};
const user = () => userEvent.setup();
const main = () => screen.getByRole('main');
const toasts = () => document.querySelector('.toasts') as HTMLElement;
/** Waits for the loaded screen: the h1 and the form (or the read-only view) are in place. */
const title = (text: string) => waitFor(() => { expect(screen.getByRole('heading', { level: 1, name: text })).toBeInTheDocument(); expect(document.querySelector('.st-load')).toBeNull(); });

describe('exercises list', () => {
  it('?status=draft (the dashboard\'s Needs attention) starts with the Draft filter; another value is ignored', async () => {
    getDb().exercises.slice(0, 2).forEach((e) => { e.status = 'draft'; });
    try {
      nav.search = new URLSearchParams('status=draft');
      const { unmount } = show('/exercises', <ExercisesScreen />);
      expect(await screen.findByText(rangeText(2))).toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: t('exercises.filter_status') })).toHaveTextContent(t('exercises.status_draft'));
      unmount();
      nav.search = new URLSearchParams('status=everything');
      show('/exercises', <ExercisesScreen />);
      expect(await screen.findByText(rangeText(N))).toBeInTheDocument();
    } finally {
      nav.search = new URLSearchParams();
    }
  });
  it('rows, search filters (debounced), empty state clears filters', async () => {
    const user = userEvent.setup();
    show('/exercises', <ExercisesScreen />);
    expect(await screen.findByText(rangeText(N))).toBeInTheDocument();
    // 25 rows a page, by name: the first page starts at the top of the alphabet
    expect(screen.getByRole('link', { name: 'Ab wheel rollout' })).toHaveAttribute('href', '/exercises/ab_wheel_rollout');
    expect(screen.queryByRole('link', { name: 'Flat bench press' })).toBeNull();
    await user.type(screen.getByLabelText(t('exercises.search_label')), 'Band face pull');
    expect(await screen.findByText(rangeText(1))).toBeInTheDocument();
    await user.type(screen.getByLabelText(t('exercises.search_label')), 'zzz');
    expect(await screen.findByText(t('exercises.empty_title'))).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: t('exercises.empty_action') }).at(-1)!);
    expect(await screen.findByText(rangeText(N))).toBeInTheDocument();
  });
  it('the server filters by status and searches by name', async () => {
    devSignInAs('admin');
    expect((await getApi().exercises.list()).total).toBe(N);
    expect((await getApi().exercises.list({ filters: { status: 'draft' } })).total).toBe(0);
    const bench = await getApi().exercises.list({ q: 'BENCH' });
    expect(bench.total).toBeGreaterThan(0);
    expect(bench.items.every((e) => /bench/i.test(e.name))).toBe(true);
    expect(mediaSummary(undefined)).toBe(t('media.status_pending'));
  });
  it('the list sits in one panel; media without a file is a muted, labelled icon and a missing Updated date is a dash, not "None"', async () => {
    show('/exercises', <ExercisesScreen />);
    const table = await screen.findByRole('table', { name: t('exercises.title') });
    expect(table.closest('.tpanel')!.querySelector('.tpanel-bar')).toContainElement(screen.getByLabelText(t('exercises.search_label')));
    const row = within(table).getAllByRole('row')[1]; // the seed has no uploaded media and no Updated dates
    const image = within(row).getByRole('img', { name: t('exercises.media_slot', { slot: t('media.slot_image'), status: t('media.status_pending') }) });
    expect(image.parentElement).toHaveClass('muted');
    expect(within(row).queryByText(t('common.none'), { selector: ':not(.sr-only)' })).toBeNull();
  });
  it('every library exercise passes the form checks, stretching and cardio included; the Type field offers all four', async () => {
    const rows = getDb().exercises; // the whole seed library, as the fake backend stores it
    expect(new Set(rows.map((e) => e.exercise_type))).toEqual(new Set(EXERCISE_TYPES));
    for (const e of rows) expect([e.id, validateExercise(exerciseToInput(e), rows, e.id, true)]).toEqual([e.id, {}]);
    expect(typeOptions().map((o) => o.label)).toEqual(['Compound', 'Isolation', 'Stretching', 'Cardio']);
  });
  it('RBAC: admin gets Add exercise (primary); support gets the no-create note instead', async () => {
    show('/exercises', <ExercisesScreen />);
    expect(await screen.findByRole('button', { name: t('exercises.add') })).toHaveClass('btn-primary');
    await user().click(screen.getByRole('button', { name: t('exercises.add') }));
    expect(nav.push).toHaveBeenCalledWith('/exercises/new');
  });
  it('support: no Add button, the view-only note', async () => {
    show('/exercises', <ExercisesScreen />, 'support');
    expect(await screen.findByText(rangeText(N))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('exercises.add') })).toBeNull();
    expect(main()).toHaveTextContent(t('access.no_create', { items: t('access.area_items.exercises') }));
  });
  it('offline: error state with Retry', async () => {
    devSignInAs('admin');
    setMode('offline');
    show('/exercises', <ExercisesScreen />);
    expect(await screen.findByRole('button', { name: t('common.retry') })).toBeInTheDocument();
    expect(document.querySelector('.st-err')).toHaveTextContent(t('exercises.error_offline'));
  });
});


describe('new exercise', () => {
  it('support sees the no-create note, not a form', async () => {
    show('/exercises/new', <ExerciseEditor id={null} />, 'support');
    await title(t('exercises.new_title'));
    expect(main()).toHaveTextContent(t('access.no_create', { items: t('access.area_items.exercises') }));
    expect(screen.queryByRole('button', { name: t('common.save_draft') })).toBeNull();
  });
  it('empty submit: errors under fields + summary + toast; name + category save a draft', async () => {
    const u = user();
    show('/exercises/new', <ExerciseEditor id={null} />);
    await title(t('exercises.new_title'));
    expect(main()).toHaveTextContent(t('exercises.draft_note'));
    await u.click(screen.getByRole('button', { name: t('common.save_draft') }));
    expect(await screen.findByText(t('exercises.validation.name_required'), { selector: '.field-err span' })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Name/)).toHaveFocus();
    expect(screen.getByRole('heading', { name: t('common.error_summary_title') })).toBeInTheDocument();
    expect(await within(toasts()).findByText(tn('toast.invalid', 5))).toBeInTheDocument();
    // slug follows the name; a taken name comes back from the API
    await u.type(screen.getByLabelText(/^Name/), 'Flat bench press');
    expect(screen.getByLabelText(/^Slug/)).toHaveValue('flat-bench-press');
    await choose(u, screen.getByRole('combobox', { name: /^Category/ }), 'Chest');
    // like the server, a draft also needs its difficulty and type
    await choose(u, screen.getByRole('combobox', { name: /^Difficulty/ }), 'Beginner');
    await choose(u, screen.getByRole('combobox', { name: /^Type/ }), 'Compound');
    await u.click(screen.getByRole('button', { name: t('common.save_draft') }));
    expect(await screen.findByText(t('exercises.validation.name_taken', { name: 'Flat bench press' }), { selector: '.field-err span' })).toBeInTheDocument();
    await u.clear(screen.getByLabelText(/^Name/));
    await u.type(screen.getByLabelText(/^Name/), 'Test band press');
    await u.click(screen.getByRole('button', { name: t('common.save_draft') }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/exercises/test_band_press'));
    expect(await within(toasts()).findByText(t('exercises.toast_draft_saved'))).toBeInTheDocument();
    expect((await getApi().exercises.get('test_band_press')).status).toBe('draft');
  });
});

describe('edit exercise', () => {
  it('read-only for support: values, no inputs, no actions', async () => {
    show('/exercises/flat_bench_press', <ExerciseEditor id="flat_bench_press" />, 'support');
    await title('Flat bench press');
    expect(main()).toHaveTextContent(t('common.read_only_note'));
    expect(main().querySelector('input, textarea, select')).toBeNull();
    for (const b of [t('common.save'), t('exercises.unpublish'), t('common.delete')]) expect(screen.queryByRole('button', { name: b })).toBeNull();
    expect(within(main()).getByRole('link', { name: t('nav.mapping') })).toHaveAttribute('href', '/mapping/flat_bench_press');
  });
  it('publish runs the full check on what is saved; unsaved edits block it', async () => {
    const u = user();
    devSignInAs('admin');
    await getApi().exercises.create({ ...(await import('@/shared/lib/domain/content')).blankExercise(), name: 'Band press', slug: 'band-press', category: 'chest', difficulty: 'beginner', exercise_type: 'compound' });
    show('/exercises/band_press', <ExerciseEditor id="band_press" />);
    await title(t('exercises.edit_title', { name: 'Band press' }));
    await u.click(screen.getByRole('button', { name: t('common.publish') }));
    expect(await screen.findByText(t('exercises.publish_incomplete'))).toBeInTheDocument();
    expect(screen.getByText(t('exercises.validation.description_required'), { selector: '.field-err span' })).toBeInTheDocument();
    // edits block publish until saved
    await u.type(screen.getByLabelText(/^Breathing/), 'x');
    await u.click(screen.getByRole('button', { name: t('common.publish') }));
    expect(document.getElementById('pub-err')).toHaveTextContent(t('common.publish_save_first'));
  });
  it('publish needs a primary muscle (line links to Muscle mapping), then confirms and publishes', async () => {
    const u = user();
    devSignInAs('admin');
    const api = getApi();
    const full = { ...exerciseToInput(await api.exercises.get('dumbbell_fly')), name: 'Fly copy', slug: 'fly-copy' };
    await api.exercises.create(full);
    await api.exercises.update('fly_copy', full);
    show('/exercises/fly_copy', <ExerciseEditor id="fly_copy" />);
    await title(t('exercises.edit_title', { name: 'Fly copy' }));
    await u.click(screen.getByRole('button', { name: t('common.publish') }));
    const line = await screen.findByText(t('exercises.validation.publish_needs_mapping'));
    expect(within(line.closest('#pub-err') as HTMLElement).getByRole('link', { name: t('nav.mapping') })).toHaveAttribute('href', '/mapping/fly_copy');
    await act(async () => { await api.mapping.save('fly_copy', { primary: ['pectoralis_major_sternal'], secondary: [] }); });
    await waitFor(() => expect(within(main()).getByText('Pectoralis major (sternocostal part)', { exact: false })).toBeInTheDocument());
    await u.click(screen.getByRole('button', { name: t('common.publish') }));
    const dlg = await screen.findByRole('dialog');
    expect(dlg).toHaveTextContent(t('exercises.publish_title', { name: 'Fly copy' }));
    await u.click(within(dlg).getByRole('button', { name: t('exercises.publish_confirm') }));
    expect(await within(toasts()).findByText(t('exercises.toast_published'))).toBeInTheDocument();
    expect((await api.exercises.get('fly_copy')).status).toBe('published');
  });
  it('Move to draft: confirm, toast with Undo; Undo publishes again', async () => {
    const u = user();
    show('/exercises/decline_bench_press', <ExerciseEditor id="decline_bench_press" />);
    await title(t('exercises.edit_title', { name: 'Decline bench press' }));
    await u.click(screen.getByRole('button', { name: t('exercises.unpublish') }));
    const dlg = await screen.findByRole('dialog');
    expect(dlg).toHaveTextContent(t('exercises.unpublish_title', { name: 'Decline bench press' }));
    await u.click(within(dlg).getByRole('button', { name: t('exercises.unpublish') }));
    expect(await within(toasts()).findByText(t('exercises.toast_unpublished'))).toBeInTheDocument();
    expect((await getApi().exercises.get('decline_bench_press')).status).toBe('draft');
    await u.click(within(toasts()).getByRole('button', { name: t('toast.undo') }));
    expect(await within(toasts()).findByText(t('exercises.toast_published'))).toBeInTheDocument();
    expect((await getApi().exercises.get('decline_bench_press')).status).toBe('published');
  });
  it('delete blocked by programs lists them with links; featured blocks with a Go to Featured dialog', async () => {
    const u = user();
    const { unmount } = show('/exercises/flat_bench_press', <ExerciseEditor id="flat_bench_press" />);
    await title(t('exercises.edit_title', { name: 'Flat bench press' }));
    await u.click(screen.getByRole('button', { name: t('common.delete') }));
    const dlg = await screen.findByRole('alertdialog');
    expect(dlg).toHaveTextContent(t('exercises.delete_blocked_title', { name: 'Flat bench press' }));
    expect(within(dlg).getAllByRole('link')[0].getAttribute('href')).toMatch(/^\/programs\//);
    expect(within(dlg).queryByRole('button', { name: t('exercises.unpublish') })).toBeNull();
    unmount();
    show('/exercises/face_pull', <ExerciseEditor id="face_pull" />);
    await title(t('exercises.edit_title', { name: 'Face pull' }));
    await u.click(screen.getByRole('button', { name: t('exercises.unpublish') }));
    const fd = await screen.findByRole('alertdialog');
    expect(fd).toHaveTextContent(t('exercises.unpublish_blocked_title', { name: 'Face pull' }));
    expect(fd).toHaveTextContent(t('featured.slot_explore_exercise'));
    await u.click(within(fd).getByRole('button', { name: t('common.go_to', { area: t('nav.featured') }) }));
    expect(nav.push).toHaveBeenCalledWith('/featured');
  });
  it('custom routine only: Move to draft is offered from the delete dialog', async () => {
    const u = user();
    show('/exercises/reverse_wrist_curl', <ExerciseEditor id="reverse_wrist_curl" />);
    await title(t('exercises.edit_title', { name: 'Reverse wrist curl' }));
    await u.click(screen.getByRole('button', { name: t('common.delete') }));
    const dlg = await screen.findByRole('alertdialog');
    expect(dlg).toHaveTextContent(tn('exercises.delete_blocked_custom', 1));
    await u.click(within(dlg).getByRole('button', { name: t('exercises.unpublish') }));
    expect(await screen.findByRole('dialog')).toHaveTextContent(t('exercises.unpublish_title', { name: 'Reverse wrist curl' }));
  });
  it('unused exercise: danger confirm deletes and returns to the list', async () => {
    const u = user();
    devSignInAs('admin');
    await getApi().exercises.create({ ...(await import('@/shared/lib/domain/content')).blankExercise(), name: 'Gone soon', slug: 'gone-soon', category: 'chest', difficulty: 'beginner', exercise_type: 'compound' });
    show('/exercises/gone_soon', <ExerciseEditor id="gone_soon" />);
    await title(t('exercises.edit_title', { name: 'Gone soon' }));
    await u.click(screen.getByRole('button', { name: t('common.delete') }));
    const dlg = await screen.findByRole('alertdialog');
    const del = within(dlg).getByRole('button', { name: t('exercises.delete_confirm') });
    expect(del).toHaveClass('btn-danger');
    await u.click(del);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/exercises'));
    expect(await within(toasts()).findByText(t('exercises.toast_deleted'))).toBeInTheDocument();
  });
  it('save offline: one error toast, edits kept; online save succeeds', async () => {
    const u = user();
    show('/exercises/decline_bench_press', <ExerciseEditor id="decline_bench_press" />);
    await title(t('exercises.edit_title', { name: 'Decline bench press' }));
    await u.type(screen.getByLabelText(/^Breathing/), ' Slowly.');
    act(() => { setMode('offline'); });
    await u.click(screen.getByRole('button', { name: t('common.save') }));
    expect(await within(toasts()).findByText(t('toast.save_error_offline'))).toBeInTheDocument();
    expect((screen.getByLabelText(/^Breathing/) as HTMLTextAreaElement).value).toContain('Slowly.');
    act(() => { setMode('normal'); });
    await u.click(screen.getByRole('button', { name: t('common.save') }));
    expect(await within(toasts()).findByText(t('exercises.toast_saved'))).toBeInTheDocument();
  });
  it('an id that is not an id never reaches the API', () => {
    show('/exercises/x', <ExerciseEditor id={'../../etc'} />);
    expect(main()).toHaveTextContent(t('exercises.not_found'));
    expect(screen.getByRole('link', { name: t('exercises.back_to_list') })).toHaveAttribute('href', '/exercises');
  });
  it('error summary lists fields in form order', () => {
    expect(sortedErrors({ safety: 'c', name: 'a', 'movement_steps.1': 'b' }).map((e) => e.target)).toEqual(['f-name', 'f-movement_steps-1', 'f-safety']);
  });
});
