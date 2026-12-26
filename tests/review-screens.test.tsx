/* Screen-level checks for the review round: Programs Move to draft / Delete, Muscles exercise-count link + group
   rename / delete + no-delete note, Exercises ?muscle= filter, exercise read-only (ID, numbered lists), mesh
   mapping rows (side-by-side actions, row click previews), anatomy versions table (no row count, one-line cells),
   mapping role section layout. The 3D preview is stubbed (jsdom has no WebGL). */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnatomyScreen } from '@/features/anatomy/components/AnatomyScreen';
import { ExerciseEditor } from '@/features/exercises/components/ExerciseEditor';
import { ExercisesScreen } from '@/features/exercises/components/ExercisesScreen';
import { MappingEditor } from '@/features/mapping/components/MappingEditor';
import { MuscleEditor } from '@/features/muscles/components/MuscleEditor';
import { MusclesScreen } from '@/features/muscles/components/MusclesScreen';
import { ProgramEditorScreen } from '@/features/programs/components/ProgramEditorScreen';
import { t, tn } from '@/shared/copy';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { getApi } from '@/shared/lib/api';
import type { StaffRole } from '@/shared/types/data';
import { devSignInAs } from './fake-api/server';
import { getDb } from './fake-api/store';
import { EXERCISES } from './fake-api/data';
import { nav } from './helpers/next';
import { rangeText } from './helpers/pages';

const preview = vi.hoisted(() => ({ props: null as null | { meshes?: string[] | null } }));
vi.mock('@/shared/anatomy/AnatomyPreview', () => ({
  AnatomyPreview: (p: NonNullable<typeof preview.props>) => { preview.props = p; return <div data-testid="preview" />; },
}));

const show = (url: string, ui: ReactNode, role: StaffRole = 'admin') => {
  devSignInAs(role);
  const u = new URL(url, 'http://x');
  nav.path = u.pathname;
  nav.search = u.searchParams;
  return render(<Providers><AdminShell>{ui}</AdminShell></Providers>);
};
const loaded = (h1: string | RegExp) => waitFor(() => {
  expect(screen.getByRole('heading', { level: 1, name: h1 })).toBeInTheDocument();
  expect(document.querySelector('.st-load')).toBeNull();
}, { timeout: 3000 });
const toast = (text: string) => screen.findByText(text, {}, { timeout: 3000 });
afterEach(() => { nav.search = new URLSearchParams(); });

describe('programs: Move to draft and Delete on the editor', () => {
  it('admin: Move to draft (confirm) -> draft + toast; the button becomes Publish', async () => {
    const user = userEvent.setup();
    show('/programs/full_body_3day', <ProgramEditorScreen id="full_body_3day" />);
    await loaded(t('programs.edit_title', { name: 'Full body, 3 days' }));
    await user.click(screen.getByRole('button', { name: t('programs.unpublish') }));
    const dlg = screen.getByRole('dialog', { name: t('programs.unpublish_title', { name: 'Full body, 3 days' }) });
    expect(dlg).toHaveAccessibleDescription(t('programs.unpublish_body'));
    await user.click(within(dlg).getByRole('button', { name: t('programs.unpublish') }));
    await toast(t('programs.toast_unpublished'));
    expect(getDb().programs.find((p) => p.id === 'full_body_3day')?.status).toBe('draft');
    expect(await screen.findByRole('button', { name: t('common.publish') })).toBeInTheDocument();
  });
  it('featured program: Move to draft is blocked with a dialog that leads to Featured content', async () => {
    const user = userEvent.setup();
    show('/programs/upper_lower_4day', <ProgramEditorScreen id="upper_lower_4day" />);
    await loaded(/upper\/lower/i);
    await user.click(screen.getByRole('button', { name: t('programs.unpublish') }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: t('programs.unpublish') }));
    const blocked = await screen.findByRole('alertdialog', { name: /Can't move .* to draft/ });
    expect(blocked).toHaveAccessibleDescription(/Remove it from Featured content first/);
    expect(within(blocked).getByRole('button', { name: t('common.go_to', { area: t('nav.featured') }) })).toBeInTheDocument();
    expect(getDb().programs.find((p) => p.id === 'upper_lower_4day')?.status).toBe('published');
  });
  it('Delete: danger confirm, then back to the list with a toast', async () => {
    const user = userEvent.setup();
    show('/programs/full_body_3day', <ProgramEditorScreen id="full_body_3day" />, 'content_editor');
    await loaded(t('programs.edit_title', { name: 'Full body, 3 days' }));
    await user.click(screen.getByRole('button', { name: t('common.delete') }));
    const dlg = screen.getByRole('alertdialog', { name: t('programs.delete_title', { name: 'Full body, 3 days' }) });
    await user.click(within(dlg).getByRole('button', { name: t('programs.delete_confirm') }));
    await toast(t('programs.toast_deleted'));
    expect(nav.replace).toHaveBeenCalledWith('/programs');
    expect(getDb().programs.some((p) => p.id === 'full_body_3day')).toBe(false);
  });
  it('Delete says what really happens (archived, logged workouts kept)', async () => {
    const user = userEvent.setup();
    show('/programs/full_body_3day', <ProgramEditorScreen id="full_body_3day" />);
    await loaded(t('programs.edit_title', { name: 'Full body, 3 days' }));
    await user.click(screen.getByRole('button', { name: t('common.delete') }));
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(t('programs.delete_body'));
  });
  it('Delete of a featured program (409) is blocked with a dialog that leads to Featured content; nothing deleted', async () => {
    const user = userEvent.setup();
    show('/programs/upper_lower_4day', <ProgramEditorScreen id="upper_lower_4day" />);
    await loaded(/upper\/lower/i);
    await user.click(screen.getByRole('button', { name: t('common.delete') }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: t('programs.delete_confirm') }));
    const blocked = await screen.findByRole('alertdialog', { name: /Can't delete/ });
    expect(blocked).toHaveAccessibleDescription(/Remove it from Featured content first/);
    expect(within(blocked).getByRole('button', { name: t('common.go_to', { area: t('nav.featured') }) })).toBeInTheDocument();
    expect(getDb().programs.some((p) => p.id === 'upper_lower_4day')).toBe(true);
  });
  it('Delete of a program someone else already deleted (404) says so in this screen\'s words', async () => {
    const user = userEvent.setup();
    show('/programs/full_body_3day', <ProgramEditorScreen id="full_body_3day" />);
    await loaded(t('programs.edit_title', { name: 'Full body, 3 days' }));
    getDb().programs = getDb().programs.filter((p) => p.id !== 'full_body_3day');
    await user.click(screen.getByRole('button', { name: t('common.delete') }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: t('programs.delete_confirm') }));
    expect(await toast(t('programs.not_found'))).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
  it('support (view only) sees neither button', async () => {
    show('/programs/full_body_3day', <ProgramEditorScreen id="full_body_3day" />, 'support');
    await loaded('Full body, 3 days');
    expect(screen.queryByRole('button', { name: t('programs.unpublish') })).toBeNull();
    expect(screen.queryByRole('button', { name: t('common.delete') })).toBeNull();
  });
});

// the groups card is the second tab of Muscles & groups
const openGroupsTab = async () => {
  await userEvent.click(screen.getByRole('tab', { name: t('muscles.groups_title') }));
  await screen.findByRole('region', { name: t('muscles.groups_title') });
};
describe('muscles: exercise counts link to Exercises; groups card; no muscle delete', () => {
  it('the count is a link to /exercises?muscle=<id> with a full name', async () => {
    show('/muscles', <MusclesScreen />, 'support');
    await loaded(t('muscles.title'));
    const n = (await getApi().muscles.summary()).pectoralis_major_sternal.exercises;
    const link = screen.getByRole('link', { name: tn('muscles.exercises_link', n, { name: 'Pectoralis major (sternocostal part)' }) });
    expect(link).toHaveAttribute('href', '/exercises?muscle=pectoralis_major_sternal');
    expect(link).toHaveTextContent(String(n));
  });
  it('built-in groups: Rename only; a new empty custom group can be deleted after a confirm', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    await getApi().muscles.createGroup('Grip', 99);
    show('/muscles', <MusclesScreen />);
    await loaded(t('muscles.title'));
    await openGroupsTab();
    const card = screen.getByRole('region', { name: t('muscles.groups_title') });
    expect(within(card).getByRole('button', { name: t('muscles.rename_group_for', { name: 'Chest' }) })).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: t('muscles.delete_group_for', { name: 'Chest' }) })).toBeNull();
    await user.click(within(card).getByRole('button', { name: t('muscles.delete_group_for', { name: 'Grip' }) }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: t('muscles.delete_group_confirm') }));
    await toast(t('muscles.toast_group_deleted'));
    expect(getDb().groups.some((g) => g.display_name === 'Grip')).toBe(false);
  });
  it('group Delete: the confirm names the group and says its name is not reused', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    await getApi().muscles.createGroup('Grip', 99);
    show('/muscles', <MusclesScreen />);
    await loaded(t('muscles.title'));
    await openGroupsTab();
    await user.click(screen.getByRole('button', { name: t('muscles.delete_group_for', { name: 'Grip' }) }));
    const dlg = screen.getByRole('alertdialog', { name: t('muscles.delete_group_title', { name: 'Grip' }) });
    expect(dlg).toHaveAccessibleDescription(t('muscles.delete_group_body', { name: 'Grip' }));
    expect(within(dlg).getByRole('button', { name: t('muscles.delete_group_confirm') })).toHaveClass('btn-danger');
  });
  it('group Delete refused (409: a muscle was moved into it meanwhile): the reason shows, the group stays', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    const grip = await getApi().muscles.createGroup('Grip', 99);
    show('/muscles', <MusclesScreen />);
    await loaded(t('muscles.title'));
    await openGroupsTab();
    getDb().muscles[0].group = grip.id;
    await user.click(screen.getByRole('button', { name: t('muscles.delete_group_for', { name: 'Grip' }) }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: t('muscles.delete_group_confirm') }));
    const card = screen.getByRole('region', { name: t('muscles.groups_title') });
    expect(await within(card).findByRole('alert')).toHaveTextContent(/Move it to another group first/);
    expect(getDb().groups.some((g) => g.id === grip.id)).toBe(true);
  });
  it('group Delete of a group already gone (404) says so', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    const grip = await getApi().muscles.createGroup('Grip', 99);
    show('/muscles', <MusclesScreen />);
    await loaded(t('muscles.title'));
    await openGroupsTab();
    getDb().groups = getDb().groups.filter((g) => g.id !== grip.id);
    await user.click(screen.getByRole('button', { name: t('muscles.delete_group_for', { name: 'Grip' }) }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: t('muscles.delete_group_confirm') }));
    const card = screen.getByRole('region', { name: t('muscles.groups_title') });
    expect(await within(card).findByRole('alert')).toHaveTextContent(t('muscles.group_not_found'));
  });
  it('Rename: the dialog checks the name, saves, toasts', async () => {
    const user = userEvent.setup();
    show('/muscles', <MusclesScreen />, 'content_editor');
    await loaded(t('muscles.title'));
    await openGroupsTab();
    const card = screen.getByRole('region', { name: t('muscles.groups_title') });
    await user.click(within(card).getByRole('button', { name: t('muscles.rename_group_for', { name: 'Chest' }) }));
    const dlg = screen.getByRole('dialog', { name: t('muscles.rename_title', { name: 'Chest' }) });
    const field = within(dlg).getByLabelText(new RegExp(t('muscles.group_name')));
    await user.clear(field);
    await user.type(field, 'Back');
    await user.click(within(dlg).getByRole('button', { name: t('muscles.rename_save') }));
    expect(within(dlg).getByText(t('muscles.group_validation_name_taken', { name: 'Back' }))).toBeInTheDocument();
    await user.clear(field);
    await user.type(field, 'Chest & pecs');
    await user.click(within(dlg).getByRole('button', { name: t('muscles.rename_save') }));
    await toast(t('muscles.toast_group_renamed'));
    expect(getDb().groups.find((g) => g.id === 'chest')?.display_name).toBe('Chest & pecs');
  });
  it('support sees the groups but no Rename / Delete', async () => {
    show('/muscles', <MusclesScreen />, 'support');
    await loaded(t('muscles.title'));
    await openGroupsTab();
    const card = screen.getByRole('region', { name: t('muscles.groups_title') });
    expect(within(card).queryByRole('button')).toBeNull();
  });
  it('the muscle editor explains why muscles are not deleted (and offers no Delete)', async () => {
    show('/muscles/deltoid_lateral', <MuscleEditor id="deltoid_lateral" />);
    await loaded(/Deltoid \(lateral\)/);
    expect(screen.getByText(t('muscles.no_delete_note'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('common.delete') })).toBeNull();
  });
});

describe('exercises ?muscle= filter', () => {
  it('narrows the list to the exercises mapped to that muscle, with a way back to all', async () => {
    const user = userEvent.setup();
    show('/exercises?muscle=pectoralis_major_sternal', <ExercisesScreen />, 'support');
    await loaded(t('exercises.title'));
    const mapped = new Set(getDb().exm.filter((x) => x.muscle_id === 'pectoralis_major_sternal').map((x) => x.exercise_id));
    expect(screen.getByText(t('exercises.filter_muscle', { name: 'Pectoralis major (sternocostal part)' }))).toBeInTheDocument();
    expect(screen.getByText(rangeText(mapped.size))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Flat bench press' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t('exercises.filter_muscle_clear') }));
    expect(nav.replace).toHaveBeenCalledWith('/exercises');
  });
  it.each(['no_such_muscle', '../../etc', 'A B'])('an unknown or malformed muscle (%s) shows a note and every exercise', async (m) => {
    show(`/exercises?muscle=${encodeURIComponent(m)}`, <ExercisesScreen />, 'support');
    await loaded(t('exercises.title'));
    expect(screen.getByText(t('exercises.filter_muscle_unknown'))).toBeInTheDocument();
    expect(screen.getByText(rangeText(EXERCISES.length))).toBeInTheDocument();
  });
});

describe('exercise read-only view', () => {
  it('shows the ID and numbers Steps, Common mistakes and Safety', async () => {
    show('/exercises/flat_bench_press', <ExerciseEditor id="flat_bench_press" />, 'support');
    await loaded('Flat bench press');
    expect(screen.getByText(t('exercises.fields.id')).closest('dl')).toHaveTextContent('flat_bench_press');
    for (const label of [t('exercises.fields.movement_steps'), t('exercises.fields.common_mistakes'), t('exercises.fields.safety')]) {
      expect(screen.getByText(label).closest('dl')?.querySelector('ol.ro-num')).not.toBeNull();
    }
  });
});

describe('anatomy tables', () => {
  it('3D body: the Preview button stays on one line; clicking a row previews it', async () => {
    const user = userEvent.setup();
    show('/anatomy', <AnatomyScreen />);
    await loaded(t('anatomy.title'));
    // a server page of 25: search brings any muscle onto it
    await user.type(await screen.findByLabelText(t('muscles.search_label')), 'trapezius');
    const prevBtn = await screen.findByRole('button', { name: t('anatomy.mesh_preview_for', { name: 'Trapezius (upper)' }) });
    const row = prevBtn.closest('tr')!;
    expect(prevBtn.closest('td')).toHaveClass('nowrap');
    await user.click(within(row).getByRole('rowheader'));
    await waitFor(() => expect(row).toHaveAttribute('aria-selected', 'true'));
    expect(preview.props?.meshes).toEqual(expect.arrayContaining(['trapezius__l']));
  });
});

describe('mapping role sections', () => {
  it('a section of the left card: accent icon head, chips and a full-width muscle picker', async () => {
    show('/mapping/flat_bench_press', <MappingEditor exerciseId="flat_bench_press" />);
    const section = await screen.findByRole('region', { name: t('mapping.primary_label') }, { timeout: 3000 });
    expect(section).toHaveClass('map-role');
    expect(section.closest('.card')).toHaveClass('map-main');
    expect(section.querySelector('.card-head .ico-tile.tone-accent')).not.toBeNull();
    expect(section.querySelector(':scope > .fld.full input[role="combobox"]')).not.toBeNull();
  });
});
