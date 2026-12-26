/* Live field checks in every form (user 2026-12-25): a fresh field stays quiet while typed into, is checked when it
   first loses focus, then re-checks on every change (so a fix clears the error at once); after a Save attempt every
   field re-checks live. The shared hook first, then one live-clear test per form. */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useMemo, useState, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { SignInForm } from '@/features/auth/components/SignInForm';
import { ConfigScreen } from '@/features/config/components/ConfigScreen';
import { ExerciseEditor } from '@/features/exercises/components/ExerciseEditor';
import { FeaturedScreen } from '@/features/featured/components/FeaturedScreen';
import { MuscleEditor } from '@/features/muscles/components/MuscleEditor';
import { MusclesScreen } from '@/features/muscles/components/MusclesScreen';
import { FoodEditorScreen } from '@/features/nutrition/components/FoodEditorScreen';
import { ProgramEditorScreen } from '@/features/programs/components/ProgramEditorScreen';
import { ReportDetailScreen } from '@/features/reports/components/ReportDetailScreen';
import { NEXT } from '@/features/reports/lib/reports';
import { UserDetailScreen } from '@/features/users/components/UserDetailScreen';
import { t } from '@/shared/copy';
import { useLiveErrors } from '@/shared/hooks/useLiveErrors';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { devSignInAs } from './fake-api/server';
import { nav } from './helpers/next';
import { renderScreen } from './helpers/people';

const show = (path: string, ui: ReactNode) => {
  devSignInAs('admin');
  nav.path = path;
  return render(<Providers><AdminShell>{ui}</AdminShell></Providers>);
};
/** The error under a field (not the polite announcement, which carries the same text). */
const fieldErr = (text: string) => screen.queryByText(text, { selector: '.field-err span' });

/** A one-field form on the hook: the name is required. */
function Harness() {
  const [name, setName] = useState('');
  const live = useLiveErrors(useMemo((): Record<string, string> => (name.trim() ? {} : { name: 'Enter a name.' }), [name]));
  return (
    <Providers>
      <form noValidate onBlur={live.onBlur} onSubmit={(e) => { e.preventDefault(); live.attempt(); }}>
        <div className="fld">
          <label htmlFor="f-name">Name</label>
          <input id="f-name" value={name} onChange={(e) => setName(e.target.value)} />
          <button type="button" id="f-name-list">Open list</button>
        </div>
        {live.errors.name && <p className="field-err"><span>{live.errors.name}</span></p>}
        <label htmlFor="f-other">Other</label>
        <input id="f-other" />
        <button type="submit">Save</button>
      </form>
    </Providers>
  );
}

describe('useLiveErrors', () => {
  it('untouched: no error; blur: error; fix: clears live; break again: back at once', async () => {
    const u = userEvent.setup();
    render(<Harness />);
    const name = screen.getByLabelText('Name');
    await u.click(name);
    await u.type(name, 'a');
    await u.clear(name);
    expect(fieldErr('Enter a name.')).toBeNull(); // still focused, never left: quiet
    await u.click(screen.getByLabelText('Other'));
    expect(fieldErr('Enter a name.')).toBeInTheDocument();
    await u.type(name, 'Bo');
    expect(fieldErr('Enter a name.')).toBeNull();
    await u.clear(name);
    expect(fieldErr('Enter a name.')).toBeInTheDocument();
  });
  it('focus moving into the same field (its open list) is not leaving it: no error until focus goes elsewhere', async () => {
    const u = userEvent.setup();
    render(<Harness />);
    await u.click(screen.getByLabelText('Name'));
    await u.click(screen.getByRole('button', { name: 'Open list' }));
    expect(fieldErr('Enter a name.')).toBeNull();
    await u.click(screen.getByLabelText('Other'));
    expect(fieldErr('Enter a name.')).toBeInTheDocument();
  });
  it('a Save attempt shows untouched fields too, then they re-check live', async () => {
    const u = userEvent.setup();
    render(<Harness />);
    expect(fieldErr('Enter a name.')).toBeNull();
    await act(async () => { fireEvent.submit(screen.getByRole('button', { name: 'Save' }).closest('form')!); });
    expect(fieldErr('Enter a name.')).toBeInTheDocument();
    await u.type(screen.getByLabelText('Name'), 'x');
    expect(fieldErr('Enter a name.')).toBeNull();
  });
});

describe('every form checks live', () => {
  it('sign in: the email format shows on leaving the field and goes once it is fixed', async () => {
    const u = userEvent.setup();
    render(<Providers><SignInForm /></Providers>);
    const email = screen.getByLabelText(t('sign_in.email_label'));
    await u.type(email, 'diya');
    expect(fieldErr(t('sign_in.error_email_format'))).toBeNull();
    await u.tab();
    expect(fieldErr(t('sign_in.error_email_format'))).toBeInTheDocument();
    expect(email).toHaveAttribute('aria-invalid', 'true');
    await u.type(email, '@example.com');
    expect(fieldErr(t('sign_in.error_email_format'))).toBeNull();
  });

  it('exercise editor: a required name', async () => {
    const u = userEvent.setup();
    show('/exercises/new', <ExerciseEditor id={null} />);
    const name = await screen.findByLabelText(/^Name/);
    await u.click(name);
    await u.tab();
    expect(fieldErr(t('exercises.validation.name_required'))).toBeInTheDocument();
    await u.type(name, 'Cable fly');
    expect(fieldErr(t('exercises.validation.name_required'))).toBeNull();
    // no summary until Save is tried
    expect(screen.queryByRole('heading', { name: t('common.error_summary_title') })).toBeNull();
  });

  it('muscle editor: a required location', async () => {
    const u = userEvent.setup();
    show('/muscles/deltoid_lateral', <MuscleEditor id="deltoid_lateral" />);
    const loc = await screen.findByLabelText(/^Location/);
    await u.clear(loc);
    await u.tab();
    expect(fieldErr(t('muscles.validation.location_required'))).toBeInTheDocument();
    await u.type(loc, 'Side of the shoulder.');
    expect(fieldErr(t('muscles.validation.location_required'))).toBeNull();
  });

  it('program editor: a required name', async () => {
    const u = userEvent.setup();
    show('/programs/new', <ProgramEditorScreen id={null} />);
    const name = await screen.findByLabelText(/^Name/);
    await u.click(name);
    await u.tab();
    expect(fieldErr(t('programs.validation.name_required'))).toBeInTheDocument();
    await u.type(name, 'Push day');
    expect(fieldErr(t('programs.validation.name_required'))).toBeNull();
  });

  it('food editor: a required name', async () => {
    const u = userEvent.setup();
    show('/nutrition/new', <FoodEditorScreen id={null} />);
    const name = await screen.findByLabelText(new RegExp(`^${t('nutrition.fields.display_name')}`));
    await u.click(name);
    await u.tab();
    expect(fieldErr(t('nutrition.validation.name_required'))).toBeInTheDocument();
    await u.type(name, 'Oats');
    expect(fieldErr(t('nutrition.validation.name_required'))).toBeNull();
  });

  it('new group: a taken name shows on leaving the field (the groups are loaded) and goes when changed', async () => {
    const u = userEvent.setup();
    show('/muscles', <MusclesScreen />);
    await u.click(await screen.findByRole('button', { name: t('muscles.add_group') }));
    const dlg = await screen.findByRole('dialog');
    const name = within(dlg).getByLabelText(/^Group name/);
    await u.type(name, 'chest');
    expect(within(dlg).queryByText(t('muscles.group_validation_name_taken', { name: 'chest' }))).toBeNull();
    await u.tab();
    expect(within(dlg).getByText(t('muscles.group_validation_name_taken', { name: 'chest' }), { selector: '.field-err span' })).toBeInTheDocument();
    await u.type(name, ' day');
    expect(within(dlg).queryByText(/is already|taken/i, { selector: '.field-err span' })).toBeNull();
  });

  it('featured: Where is required once left, and goes when one is chosen', async () => {
    const u = userEvent.setup();
    show('/featured', <FeaturedScreen />);
    await u.click(await screen.findByRole('button', { name: t('featured.add') }));
    const dlg = await screen.findByRole('dialog');
    const slot = within(dlg).getByRole('combobox', { name: new RegExp(`^${t('featured.fields.slot')}`) });
    await u.click(slot);
    await u.tab();
    await waitFor(() => expect(within(dlg).getByText(t('featured.validation.slot_required'), { selector: '.field-err span' })).toBeInTheDocument());
    await u.click(slot);
    await u.click(within(screen.getByRole('listbox')).getAllByRole('option')[1]!);
    expect(within(dlg).queryByText(t('featured.validation.slot_required'), { selector: '.field-err span' })).toBeNull();
  });

  it('app config: the version format shows on leaving the field and goes once fixed', async () => {
    const u = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    const field = await screen.findByLabelText(t('config.min_version_label'));
    await u.clear(field);
    await u.type(field, '1.2');
    await u.tab();
    expect(fieldErr(t('config.min_version_format'))).toBeInTheDocument();
    await u.type(field, '.4');
    expect(fieldErr(t('config.min_version_format'))).toBeNull();
  });

  it('delete user: the typed email is checked on leaving the field and clears once it matches', async () => {
    const u = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<UserDetailScreen id="u_002" />);
    await u.click(await screen.findByRole('button', { name: t('users.delete_account') }));
    const dlg = await screen.findByRole('alertdialog');
    const field = within(dlg).getByRole('textbox');
    const mismatch = t('users.delete_type_mismatch', { email: 'diya.r@example.com' });
    await u.type(field, 'diya');
    await u.tab();
    expect(within(dlg).getByText(mismatch, { selector: '.field-err span' })).toBeInTheDocument();
    await u.type(field, '.r@example.com');
    expect(within(dlg).queryByText(mismatch, { selector: '.field-err span' })).toBeNull();
  });

  it('report: after Resolve is tried, the note error goes as soon as a note is typed', async () => {
    const u = userEvent.setup();
    devSignInAs('support');
    renderScreen(<ReportDetailScreen id="r_001" />);
    await u.click(await screen.findByRole('button', { name: t(NEXT.open.label) }));
    await u.click(await screen.findByRole('button', { name: t(NEXT.in_review.label) }));
    expect(fieldErr(t('reports.resolve_note_required'))).toBeInTheDocument();
    await u.type(screen.getByLabelText(t('reports.note_label')), 'Fixed the cue.');
    expect(fieldErr(t('reports.resolve_note_required'))).toBeNull();
  });
});
