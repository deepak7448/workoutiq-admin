import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { t } from '@/shared/copy';
import { ConfigScreen } from '@/features/config/components/ConfigScreen';
import { AdminShell } from '@/shared/layout/AdminShell';
import { checkSetting, confirmCopy, durationText, fieldErrorTexts, textValues } from '@/features/config/lib/config';
import { lowersOwnItems, lowersWorkoutLimit, validateClientNames, validateMaintenance, validateNumberSetting } from '@/shared/lib/domain/config';
import { getApi } from '@/shared/lib/api';
import { MATRIX } from '@/shared/lib/rbac';
import { devSignInAs } from './fake-api/server';
import { setMode } from './fake-api/connection';
import { db, expectToast, renderScreen, toasts } from './helpers/people';
import { nav } from './helpers/next';
import { saveIn } from './helpers/config';

// a switch's name is its setting label + the visible On / Off word (WCAG 2.5.3 label in name)
const sw = (label: string) => screen.getByRole('switch', { name: new RegExp(`^${label} (${t('config.on')}|${t('config.off')})$`) });
const coach = () => sw(t('config.coach_enabled'));

describe('app config', () => {
  it('flag: Turn off AI coach? -> Turn off; toast, switch state, audit, focus back on the switch', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    await screen.findByText(t('config.flags_title'));
    expect(coach()).toHaveAttribute('aria-checked', 'true');
    expect(coach()).toHaveAccessibleDescription(t('config.coach_enabled_helper'));
    await user.click(coach());
    const dlg = screen.getByRole('dialog', { name: t('config.turn_off_title', { setting: t('config.coach_enabled') }) });
    await user.click(within(dlg).getByRole('button', { name: t('config.turn_off') }));
    await expectToast(t('config.toast_flag_off', { setting: t('config.coach_enabled') }));
    await waitFor(() => expect(coach()).toHaveAttribute('aria-checked', 'false'));
    expect(db().audit.at(-1)).toMatchObject({ action: 'config.set', target: { type: 'configuration', id: 'coach_enabled' } });
    await waitFor(() => expect(coach()).toHaveFocus());
  });
  it('Cancel changes nothing', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    await screen.findByText(t('config.flags_title'));
    expect(sw(t('config.form_check_enabled'))).toHaveAccessibleName(`${t('config.form_check_enabled')} ${t('config.on')}`);
    await user.click(sw(t('config.form_check_enabled')));
    await user.click(screen.getByRole('button', { name: t('common.cancel') }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(db().config.form_check_enabled).toBe(true);
  });
  it('min version: a bad format is a field error + one error toast with focus; a good one is confirmed and saved', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    const field = await screen.findByLabelText(t('config.min_version_label'));
    await user.clear(field);
    await user.type(field, '1.2');
    await user.click(saveIn(t('config.min_version_title')));
    expect(screen.getByText(t('config.min_version_format'))).toBeInTheDocument();
    expect(field).toHaveFocus();
    await expectToast(t('toast.invalid_one'));
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.type(field, '.4');
    await user.click(saveIn(t('config.min_version_title')));
    const dlg = screen.getByRole('dialog', { name: t('config.confirm_title', { setting: t('config.min_version_title') }) });
    expect(dlg).toHaveTextContent(t('config.confirm_min_version_body', { version: '1.2.4' }));
    await user.click(within(dlg).getByRole('button', { name: t('config.confirm') }));
    await expectToast(t('config.toast_saved'));
    expect(db().config.min_app_version).toBe('1.2.4');
  });
  it('maintenance message: character count, too long is blocked, clearing says so', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    const max = db().config.maintenance_message_max_chars;
    const area = await screen.findByLabelText(t('config.maintenance_label'));
    expect(screen.getByText(t('config.char_count', { n: 0, max }))).toBeInTheDocument();
    await user.click(area);
    await user.paste('x'.repeat(max + 1));
    expect(screen.getByText(t('config.char_count', { n: max + 1, max }))).toBeInTheDocument();
    await user.click(saveIn(t('config.maintenance_title')));
    expect(screen.getByText(t('config.maintenance_too_long', { max }))).toBeInTheDocument();
    await user.clear(area);
    await user.click(saveIn(t('config.maintenance_title')));
    expect(screen.getByRole('dialog')).toHaveTextContent(t('config.confirm_maintenance_clear_body'));
  });
  it('offline: the dialog stays, one error toast naming the button, nothing saved', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    await screen.findByText(t('config.flags_title'));
    await user.click(coach());
    act(() => { setMode('offline'); });
    await user.click(screen.getByRole('button', { name: t('config.turn_off') }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(t('toast.action_error_offline', { action: t('config.turn_off') })));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(db().config.coach_enabled).toBe(true);
  });
  it('the API refuses a role without config.edit (the shell hides the area too)', async () => {
    devSignInAs('support');
    const { getApi } = await import('@/shared/lib/api');
    await expect(getApi().config.set('coach_enabled', false)).rejects.toMatchObject({ kind: 'forbidden' });
  });
  it.each([
    ['support', '/config', 'config'],
    ['content_editor', '/users', 'users'],
    ['content_editor', '/reports', 'reports'],
    ['content_editor', '/subscriptions', 'subscriptions'],
  ] as const)('%s opening %s sees No access in place', (role, path, area) => {
    devSignInAs(role);
    nav.path = path;
    renderScreen(<AdminShell><ConfigScreen /></AdminShell>);
    expect(screen.getByText(t('access.denied', { area: t(`nav.${area}`) }))).toBeInTheDocument();
    expect(screen.queryByText(t('config.flags_title'))).toBeNull();
  });
});

/** The config as the API answers it (AdminConfig), read as admin. */
async function adminConfig() {
  devSignInAs('admin');
  return getApi().config.get();
}
// Hidden characters built from code points, so the test source itself stays free of them.
const ch = (code: number) => String.fromCharCode(code);

describe('app config rules (pure)', () => {
  it('client names: the pattern comes from data; empty, too long and characters outside it fail with server keys', async () => {
    const { client_name_max_chars: max, client_name_pattern: pattern } = await adminConfig();
    expect(validateClientNames({ mobile: 'the app', admin: 'the admin site' }, max, pattern)).toEqual({});
    expect(validateClientNames({ mobile: 'फ़िटज़ोन ऐप', admin: "admin (web) site's - 2" + ch(0x2019) + 's' }, max, pattern)).toEqual({});
    for (const bad of ['fitzone.app', 'a/b', 'see: x', 'me@x', 'tab\there']) {
      expect(validateClientNames({ mobile: bad, admin: 'ok' }, max, pattern)).toEqual({ 'client_names.mobile': { key: 'errors.field_invalid' } });
    }
    expect(validateClientNames({ mobile: '   ', admin: 'x'.repeat(max + 1) }, max, pattern)).toEqual({
      'client_names.mobile': { key: 'errors.field_required' },
      'client_names.admin': { key: 'errors.too_long', params: { max } },
    });
  });
  it('maintenance: the forbidden set comes from data; line breaks pass; tab, CR, DEL, C0/C1, separators and bidi controls fail', async () => {
    const { maintenance_message_max_chars: max, maintenance_message_forbidden_pattern: forbidden } = await adminConfig();
    expect(validateMaintenance('Down for 10 min.\nBack soon.', max, forbidden)).toBeNull();
    for (const code of [0x09, 0x0d, 0x07, 0x7f, 0x85, 0x9f, 0x2028, 0x2029, 0x202a, 0x202e, 0x2066, 0x2069]) {
      expect(validateMaintenance(`a${ch(code)}b`, max, forbidden), code.toString(16)).toEqual({ key: 'errors.field_invalid' });
    }
    expect(validateMaintenance('x'.repeat(max + 1), max, forbidden)).toEqual({ key: 'errors.too_long', params: { max } });
  });
  it('limits: under min, over max and non-integers fail with the server paths and keys; the edges pass', async () => {
    const { values: { limits }, limits_ranges: r } = await adminConfig();
    expect(validateNumberSetting('limits', limits, r)).toEqual({});
    const edges = { workout: { ...limits.workout, max_kg: r.workout.max_kg.min }, daily: { ...limits.daily, workouts: r.daily.workouts.max } };
    expect(validateNumberSetting('limits', edges, r)).toEqual({});
    const bad = { workout: { ...limits.workout, max_kg: r.workout.max_kg.min - 1, max_reps: r.workout.max_reps.max + 1, max_exercises: 12.5 }, daily: { ...limits.daily, workouts: NaN } };
    expect(validateNumberSetting('limits', bad, r)).toEqual({
      'limits.workout.max_kg': { key: 'errors.too_small', params: { min: r.workout.max_kg.min } },
      'limits.workout.max_reps': { key: 'errors.too_large', params: { max: r.workout.max_reps.max } },
      'limits.workout.max_exercises': { key: 'errors.field_invalid' },
      'limits.daily.workouts': { key: 'errors.field_invalid' },
    });
  });
  it('image sizes: ranges from data, and a thumbnail must be smaller than the photo (too_large {photo - 1})', async () => {
    const { values: { image_sizes: sizes }, limits_ranges: r } = await adminConfig();
    expect(validateNumberSetting('image_sizes', sizes, r)).toEqual({});
    // the data's ranges don't overlap today (thumb max < photo min), so widen the thumbnail's to reach the rule
    const wide = { ...r, image_sizes: { ...r.image_sizes, thumb_side: { min: r.image_sizes.thumb_side.min, max: r.image_sizes.photo_max_side.max } } };
    const photo = r.image_sizes.photo_max_side.min;
    const sameAsPhoto = { ...sizes, photo_max_side: photo, thumb_side: photo };
    expect(validateNumberSetting('image_sizes', sameAsPhoto, wide)).toEqual({ 'image_sizes.thumb_side': { key: 'errors.too_large', params: { max: photo - 1 } } });
    const quality = { ...sizes, webp_quality: r.image_sizes.webp_quality.max + 1 };
    expect(validateNumberSetting('image_sizes', quality, r)).toEqual({ 'image_sizes.webp_quality': { key: 'errors.too_large', params: { max: r.image_sizes.webp_quality.max } } });
  });
  it('plans: free routines in range; ranges need at least one, known, no repeats', async () => {
    const { values: { plans }, limits_ranges: r } = await adminConfig();
    expect(validateNumberSetting('plans', plans, r)).toEqual({});
    const invalid = { 'plans.free_progress_ranges': { key: 'errors.field_invalid' } };
    expect(validateNumberSetting('plans', { ...plans, free_progress_ranges: [] }, r)).toEqual(invalid);
    expect(validateNumberSetting('plans', { ...plans, free_progress_ranges: ['week', 'week'] }, r)).toEqual(invalid);
    // an unknown range is reported on its item, like the server
    expect(validateNumberSetting('plans', { ...plans, free_progress_ranges: ['week', 'decade' as never] }, r))
      .toEqual({ 'plans.free_progress_ranges[1]': { key: 'errors.field_invalid' } });
    // a missing field is required, not invalid
    const { free_routines: _omitted, ...noRoutines } = plans;
    void _omitted;
    expect(validateNumberSetting('plans', noRoutines, r)).toEqual({ 'plans.free_routines': { key: 'errors.field_required' } });
    expect(validateNumberSetting('plans', { limits_enabled: false, free_routines: plans.free_routines }, r)).toEqual({ 'plans.free_progress_ranges': { key: 'errors.field_required' } });
    expect(validateNumberSetting('plans', { ...plans, free_routines: r.plans.free_routines.min - 1 }, r))
      .toEqual({ 'plans.free_routines': { key: 'errors.too_small', params: { min: r.plans.free_routines.min } } });
    const { limits_enabled: _switch, ...noSwitch } = plans;
    void _switch;
    expect(validateNumberSetting('plans', noSwitch, r)).toEqual({ 'plans.limits_enabled': { key: 'errors.field_required' } });
    expect(validateNumberSetting('plans', { ...plans, limits_enabled: 'true' }, r)).toEqual({ 'plans.limits_enabled': { key: 'errors.field_invalid' } });
  });
  it('uploads: ranges from data; a value that is not an object is invalid as a whole', async () => {
    const { values: { uploads }, limits_ranges: r } = await adminConfig();
    expect(validateNumberSetting('uploads', uploads, r)).toEqual({});
    expect(validateNumberSetting('uploads', { ...uploads, photo_max_mb: r.uploads.photo_max_mb.max + 1 }, r))
      .toEqual({ 'uploads.photo_max_mb': { key: 'errors.too_large', params: { max: r.uploads.photo_max_mb.max } } });
    // the admin media limits stop at the server's D-14 ceilings (the ends of their ranges)
    expect(validateNumberSetting('uploads', { ...uploads, video_max_mb: r.uploads.video_max_mb.max + 1, image_min_px: r.uploads.image_min_px.min - 1 }, r)).toEqual({
      'uploads.video_max_mb': { key: 'errors.too_large', params: { max: r.uploads.video_max_mb.max } },
      'uploads.image_min_px': { key: 'errors.too_small', params: { min: r.uploads.image_min_px.min } },
    });
    expect(validateNumberSetting('uploads', null, r)).toEqual({ uploads: { key: 'errors.field_invalid' } });
    expect(validateNumberSetting('limits', { workout: (await adminConfig()).values.limits.workout }, r)).toEqual({ 'limits.daily': { key: 'errors.field_required' } });
  });
  it('coach: ranges from data; below, above, missing and not an object answer like the server', async () => {
    const { values: { coach }, limits_ranges: r } = await adminConfig();
    expect(validateNumberSetting('coach', coach, r)).toEqual({});
    expect(validateNumberSetting('coach', { ...coach, daily_messages: r.coach.daily_messages.min - 1 }, r))
      .toEqual({ 'coach.daily_messages': { key: 'errors.too_small', params: { min: r.coach.daily_messages.min } } });
    expect(validateNumberSetting('coach', { ...coach, price_per_mtok_out_inr: r.coach.price_per_mtok_out_inr.max + 1 }, r))
      .toEqual({ 'coach.price_per_mtok_out_inr': { key: 'errors.too_large', params: { max: r.coach.price_per_mtok_out_inr.max } } });
    expect(validateNumberSetting('coach', { ...coach, fixed_replies_per_day: r.coach.fixed_replies_per_day.min - 1 }, r))
      .toEqual({ 'coach.fixed_replies_per_day': { key: 'errors.too_small', params: { min: r.coach.fixed_replies_per_day.min } } });
    const { monthly_budget_inr: _, ...noBudget } = coach;
    expect(validateNumberSetting('coach', noBudget, r)).toEqual({ 'coach.monthly_budget_inr': { key: 'errors.field_required' } });
    expect(validateNumberSetting('coach', [], r)).toEqual({ coach: { key: 'errors.field_invalid' } });
    expect(validateNumberSetting('coach', 'x', r)).toEqual({ coach: { key: 'errors.field_invalid' } });
    const c = await adminConfig();
    expect(fieldErrorTexts('coach', { 'coach.max_output_tokens': { key: 'errors.field_invalid' } }, c)).toEqual({ 'coach.max_output_tokens': t('config.limit_whole') });
    expect(confirmCopy({ key: 'coach', value: coach }, c)).toMatchObject({ title: t('config.confirm_title', { setting: t('config.coach_title') }), body: t('config.confirm_coach_body') });
  });
  it('server keys become this screen\'s words; item paths land on their list; other paths are dropped', async () => {
    const c = await adminConfig();
    const texts = fieldErrorTexts('limits', {
      'limits.workout.max_kg': { key: 'errors.too_large', params: { max: 1000 } },
      'limits.daily.workouts': { key: 'errors.field_invalid' },
      'limits.workout': { key: 'errors.field_invalid' },
      key: { key: 'errors.field_invalid' },
    }, c);
    expect(texts).toEqual({ 'limits.workout.max_kg': t('errors.too_large', { max: 1000 }), 'limits.daily.workouts': t('config.limit_whole') });
    expect(fieldErrorTexts('plans', { 'plans.free_progress_ranges': { key: 'errors.field_invalid' }, 'plans.free_routines': { key: 'errors.field_invalid' } }, c))
      .toEqual({ 'plans.free_progress_ranges': t('config.free_ranges_none'), 'plans.free_routines': t('config.limit_whole') });
    expect(fieldErrorTexts('plans', { 'plans.free_progress_ranges[2]': { key: 'errors.field_invalid' } }, c))
      .toEqual({ 'plans.free_progress_ranges': t('config.free_ranges_unknown') });
    // the thumbnail's range max keeps the generic text; a lower max is the "smaller than the photo" rule
    const thumbMax = c.limits_ranges.image_sizes.thumb_side.max;
    expect(fieldErrorTexts('image_sizes', { 'image_sizes.thumb_side': { key: 'errors.too_large', params: { max: thumbMax } } }, c))
      .toEqual({ 'image_sizes.thumb_side': t('errors.too_large', { max: thumbMax }) });
    expect(fieldErrorTexts('image_sizes', { 'image_sizes.thumb_side': { key: 'errors.too_large', params: { max: thumbMax - 1 } } }, c))
      .toEqual({ 'image_sizes.thumb_side': t('config.thumb_not_smaller', { max: thumbMax - 1 }) });
    expect(fieldErrorTexts('client_names', { 'client_names.admin': { key: 'errors.too_long', params: { max: 40 } } }, c))
      .toEqual({ 'client_names.admin': t('config.name_too_long', { max: 40 }) });
  });
  it('lowered: only a lower workout limit counts, not a daily cap or a raise', async () => {
    const before = (await adminConfig()).values.limits;
    expect(lowersWorkoutLimit(before, { ...before, daily: { ...before.daily, workouts: before.daily.workouts - 1 } })).toBe(false);
    const lower = { ...before, workout: { ...before.workout, max_kg: before.workout.max_kg - 1 } };
    expect(lowersWorkoutLimit(before, lower)).toBe(true);
    expect(lowersWorkoutLimit(lower, before)).toBe(false);
  });
  it('checkSetting reads the form strings; "1.5" and "" are not whole numbers; the warning is only for a lowered workout limit', async () => {
    const c = await adminConfig();
    // the form's value(path) with some fields typed over
    const form = (typed: Record<string, string>) => (p: string) => typed[p] ?? textValues(c)[p];
    const { errors } = checkSetting('limits', form({ 'limits.workout.max_kg': '1.5', 'limits.daily.workouts': '' }), c);
    expect(Object.keys(errors)).toEqual(['limits.workout.max_kg', 'limits.daily.workouts']);
    const lower = checkSetting('limits', form({ 'limits.workout.max_kg': String(c.limits_ranges.workout.max_kg.min) }), c).change;
    expect(confirmCopy(lower, c).warning).toBe(t('config.limits_lowered_warning'));
    const dailyOnly = checkSetting('limits', form({ 'limits.daily.workouts': String(c.limits_ranges.daily.workouts.min) }), c).change;
    expect(confirmCopy(dailyOnly, c).warning).toBeUndefined();
  });
  it('durationText', () => {
    expect(durationText('86400')).toBe(t('config.duration', { h: 24, m: 0 }));
    expect(durationText('5430')).toBe(t('config.duration', { h: 1, m: 30 }));
    expect(durationText('abc')).toBeNull();
  });
});

describe('app config: sign-in email names and limits', () => {
  it('names: max chars and the section help are in the description; too long is an inline error with focus; Enter saves the whole object', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    const { client_names: names, client_name_max_chars: max } = db().config;
    const admin = await screen.findByLabelText(t('config.name_admin'));
    expect(admin).toHaveAccessibleDescription(`${t('config.names_help')} ${t('config.name_helper', { max })}`);
    expect(screen.getByText(t('config.char_count', { n: names.admin.length, max }))).toBeInTheDocument();
    await user.clear(admin);
    await user.paste('x'.repeat(max + 1));
    await user.click(saveIn(t('config.names_title')));
    await waitFor(() => expect(admin).toHaveFocus());
    expect(admin).toHaveAttribute('aria-invalid', 'true');
    expect(admin).toHaveAccessibleDescription(expect.stringContaining(t('config.name_too_long', { max })));
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.clear(admin);
    await user.type(admin, 'the web{Enter}');
    const dlg = screen.getByRole('dialog', { name: t('config.confirm_title', { setting: t('config.names_title') }) });
    expect(dlg).toHaveAccessibleDescription(t('config.confirm_names_body'));
    await user.click(within(dlg).getByRole('button', { name: t('config.confirm') }));
    await expectToast(t('config.toast_saved'));
    expect(db().config.client_names).toEqual({ mobile: names.mobile, admin: 'the web' });
    expect(db().audit.at(-1)).toMatchObject({ action: 'config.set', target: { type: 'configuration', id: 'client_names' } });
  });
  it('limits: grouped in fieldsets, range in the description, first error focused, lowering a workout limit warns first', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    const { limits, limits_ranges: r } = db().config;
    const kg = await screen.findByLabelText(t('config.limit_labels.max_kg'));
    expect(screen.getByRole('group', { name: t('config.limits_workout_title') })).toContainElement(kg);
    expect(kg).toHaveAccessibleDescription(t('config.limit_range', { ...r.workout.max_kg, unit: t('config.units.kg') }));
    const length = screen.getByLabelText(t('config.limit_labels.max_duration_s'));
    const range = t('config.limit_range', { ...r.workout.max_duration_s, unit: t('config.units.seconds') });
    expect(length).toHaveAccessibleDescription(t('config.limit_range_duration', { range, duration: durationText(String(limits.workout.max_duration_s)) ?? '' }));
    const daily = screen.getByLabelText(t('config.limit_labels.workouts'));
    await user.clear(kg);
    await user.type(kg, String(r.workout.max_kg.min - 1));
    await user.clear(daily);
    await user.type(daily, String(r.daily.workouts.max + 1));
    await user.click(saveIn(t('config.limits_title')));
    await waitFor(() => expect(kg).toHaveFocus());
    expect(kg).toHaveAccessibleDescription(expect.stringContaining(t('errors.too_small', { min: r.workout.max_kg.min })));
    expect(daily).toHaveAccessibleDescription(expect.stringContaining(t('errors.too_large', { max: r.daily.workouts.max })));
    const newKg = limits.workout.max_kg - 1;
    const newDaily = r.daily.workouts.min;
    await user.clear(kg);
    await user.type(kg, String(newKg));
    await user.clear(daily);
    await user.type(daily, String(newDaily));
    await user.click(saveIn(t('config.limits_title')));
    const dlg = screen.getByRole('dialog', { name: t('config.confirm_title', { setting: t('config.limits_title') }) });
    expect(dlg).toHaveAccessibleDescription(`${t('config.limits_lowered_warning')} ${t('config.confirm_limits_body')}`);
    await user.click(within(dlg).getByRole('button', { name: t('config.confirm') }));
    await expectToast(t('config.toast_saved'));
    expect(db().config.limits.workout.max_kg).toBe(newKg);
    expect(db().config.limits.daily.workouts).toBe(newDaily);
    expect(db().audit.at(-1)).toMatchObject({ action: 'config.set', target: { type: 'configuration', id: 'limits' } });
  });
  it('a 422 from the server lands on the matching field, with focus there after the dialog closes', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    const mobile = await screen.findByLabelText(t('config.name_mobile'));
    await user.click(saveIn(t('config.names_title')));
    // the server's rule tightens after the form checked it
    db().config.client_name_max_chars = 2;
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: t('config.confirm') }));
    await waitFor(() => expect(mobile).toHaveAccessibleDescription(expect.stringContaining(t('config.name_too_long', { max: 2 }))));
    await waitFor(() => expect(mobile).toHaveFocus());
    // the dialog's focus return (next frame) must not take it back to Save
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    expect(mobile).toHaveFocus();
  });
  it('a 422 with no matching field still says so in a toast', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    await screen.findByLabelText(t('config.limit_labels.max_kg'));
    await user.click(saveIn(t('config.limits_title')));
    // the server now knows a limit the form doesn't: its path has no field here
    (db().config.limits_ranges.workout as Record<string, { min: number; max: number }>).max_rest_s = { min: 1, max: 2 };
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: t('config.confirm') }));
    await expectToast(t('config.save_error_invalid'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('read only: note first; flags, limits, image sizes, free plan, uploads and coach limits as labelled values; the length in hours and minutes', async () => {
    devSignInAs('admin');
    // no role has config view without edit in the demo matrix, so take edit away from admin for this test
    const actions = MATRIX.admin.config;
    MATRIX.admin.config = ['view'];
    try {
      const { container } = renderScreen(<ConfigScreen />);
      await screen.findByText(t('config.flags_title'));
      expect(container.querySelector('.stack')?.firstElementChild).toHaveTextContent(t('common.read_only_note'));
      expect(screen.queryByRole('textbox')).toBeNull();
      expect(screen.queryByRole('switch')).toBeNull();
      const value = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling;
      expect(value(t('config.coach_enabled'))).toHaveTextContent(t('config.on'));
      const { limits } = db().config;
      expect(value(t('config.limit_labels.max_kg'))).toHaveTextContent(`${limits.workout.max_kg} ${t('config.units.kg')}`);
      expect(value(t('config.limit_labels.max_duration_s'))).toHaveTextContent(durationText(String(limits.workout.max_duration_s)) ?? '');
      const { image_sizes: sizes, plans, uploads } = db().config;
      expect(value(t('config.limit_labels.thumb_side'))).toHaveTextContent(`${sizes.thumb_side} ${t('config.units.px')}`);
      expect(value(t('config.limit_labels.webp_quality'))).toHaveTextContent(String(sizes.webp_quality));
      expect(value(t('config.plans_limits'))).toHaveTextContent(t('config.off'));
      expect(value(t('config.limit_labels.free_routines'))).toHaveTextContent(`${plans.free_routines} ${t('config.units.routines')}`);
      expect(value(t('config.free_ranges_legend'))).toHaveTextContent(plans.free_progress_ranges.map((r) => t(`config.progress_ranges.${r}`)).join(', '));
      expect(value(t('config.limit_labels.photo_max_mb'))).toHaveTextContent(`${uploads.photo_max_mb} ${t('config.units.mb')}`);
      expect(value(t('config.limit_labels.max_photos_total'))).toHaveTextContent(`${uploads.max_photos_total} ${t('config.units.photos')}`);
      const { coach } = db().config;
      expect(value(t('config.limit_labels.daily_messages'))).toHaveTextContent(`${coach.daily_messages} ${t('config.units.messages_per_day')}`);
      expect(value(t('config.limit_labels.fixed_replies_per_day'))).toHaveTextContent(`${coach.fixed_replies_per_day} ${t('config.units.replies_per_day')}`);
      expect(value(t('config.limit_labels.price_per_mtok_in_inr'))).toHaveTextContent(`${coach.price_per_mtok_in_inr} ${t('config.units.rupees')}`);
      expect(screen.getByText(t('config.coach_prices_placeholder'))).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: t('common.save_changes') })).toBeNull();
      expect(screen.queryByRole('checkbox')).toBeNull();
      expect(screen.queryByRole('spinbutton')).toBeNull();
      expect(screen.queryByRole('button', { name: t('common.save_changes') })).toBeNull();
    } finally {
      MATRIX.admin.config = actions;
    }
  });
  it('daily caps include food log entries and progress photos, with their ranges from data', async () => {
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    const { limits_ranges: r } = db().config;
    const meals = await screen.findByLabelText(t('config.limit_labels.new_meals'));
    expect(screen.getByRole('group', { name: t('config.limits_daily_title') })).toContainElement(meals);
    expect(meals).toHaveAccessibleDescription(t('config.limit_range', { ...r.daily.new_meals, unit: t('config.units.per_day') }));
    expect(screen.getByLabelText(t('config.limit_labels.new_photos'))).toHaveAccessibleDescription(t('config.limit_range', { ...r.daily.new_photos, unit: t('config.units.per_day') }));
  });
  it('image sizes: help and range described; a thumbnail as big as the photo is refused locally with focus; then saved', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    const { image_sizes: sizes, limits_ranges: r } = db().config;
    // widen the thumbnail range so it can reach the photo size (the data's ranges don't overlap today)
    r.image_sizes.thumb_side = { min: r.image_sizes.thumb_side.min, max: r.image_sizes.photo_max_side.max };
    const thumb = await screen.findByLabelText(t('config.limit_labels.thumb_side'));
    expect(thumb).toHaveAccessibleDescription(`${t('config.image_sizes_help')} ${t('config.limit_range', { ...r.image_sizes.thumb_side, unit: t('config.units.px') })}`);
    const quality = screen.getByLabelText(t('config.limit_labels.webp_quality'));
    expect(quality).toHaveAccessibleDescription(`${t('config.image_sizes_help')} ${t('config.quality_range', { ...r.image_sizes.webp_quality })}`);
    const photo = screen.getByLabelText(t('config.limit_labels.photo_max_side'));
    const side = r.image_sizes.photo_max_side.min;
    await user.clear(photo);
    await user.type(photo, String(side));
    await user.clear(thumb);
    await user.type(thumb, String(side));
    // quality wrong too: focus still goes to the thumbnail, the first error on screen
    await user.clear(quality);
    await user.type(quality, String(r.image_sizes.webp_quality.max + 1));
    await user.click(saveIn(t('config.image_sizes_title')));
    await waitFor(() => expect(thumb).toHaveFocus());
    expect(thumb).toHaveAccessibleDescription(expect.stringContaining(t('config.thumb_not_smaller', { max: side - 1 })));
    expect(quality).toHaveAttribute('aria-invalid', 'true');
    await user.clear(quality);
    await user.type(quality, String(sizes.webp_quality));
    await user.clear(thumb);
    await user.type(thumb, String(r.image_sizes.thumb_side.min));
    await user.click(saveIn(t('config.image_sizes_title')));
    const dlg = screen.getByRole('dialog', { name: t('config.confirm_title', { setting: t('config.image_sizes_title') }) });
    await user.click(within(dlg).getByRole('button', { name: t('config.confirm') }));
    await expectToast(t('config.toast_saved'));
    expect(db().config.image_sizes).toEqual({ ...sizes, photo_max_side: side, thumb_side: r.image_sizes.thumb_side.min });
    expect(db().audit.at(-1)).toMatchObject({ action: 'config.set', target: { type: 'configuration', id: 'image_sizes' } });
  });
  it('free plan: no range checked is an error linked to the group, with focus; a new set is saved in a fixed order', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    const group = await screen.findByRole('group', { name: t('config.free_ranges_legend') });
    const box = (r: 'week' | 'month' | 'year') => within(group).getByRole('checkbox', { name: t(`config.progress_ranges.${r}`) });
    for (const r of ['week', 'month', 'year'] as const) if ((box(r) as HTMLInputElement).checked) await user.click(box(r));
    await user.click(saveIn(t('config.plans_title')));
    await waitFor(() => expect(group).toHaveFocus());
    expect(group).toHaveAccessibleDescription(`${t('config.plans_help')} ${t('config.plans_limits_off_note')} ${t('config.free_ranges_none')}`);
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(box('year'));
    await user.click(box('week'));
    await user.click(saveIn(t('config.plans_title')));
    const dlg = screen.getByRole('dialog', { name: t('config.confirm_title', { setting: t('config.plans_title') }) });
    await user.click(within(dlg).getByRole('button', { name: t('config.confirm') }));
    await expectToast(t('config.toast_saved'));
    expect(db().config.plans.free_progress_ranges).toEqual(['week', 'year']);
    expect(db().audit.at(-1)).toMatchObject({ action: 'config.set', target: { type: 'configuration', id: 'plans' } });
  });
  it('free plan limits: off by default with a note; the keyboard turns them on; saved with the card and audited', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    await screen.findByText(t('config.plans_title'));
    const limits = () => sw(t('config.plans_limits'));
    const note = () => screen.queryByText(t('config.plans_limits_off_note'));
    const routines = screen.getByLabelText(t('config.limit_labels.free_routines'));
    const saveCard = async (body: string) => {
      await user.click(saveIn(t('config.plans_title')));
      const dlg = screen.getByRole('dialog', { name: t('config.confirm_title', { setting: t('config.plans_title') }) });
      expect(dlg).toHaveAccessibleDescription(body);
      await user.click(within(dlg).getByRole('button', { name: t('config.confirm') }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    };
    // the browser's "leave page?" prompt is asked only when there are unsaved changes
    const unsaved = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    const before = structuredClone(db().config.plans);
    expect(before.limits_enabled).toBe(false);
    expect(limits()).toHaveAttribute('aria-checked', 'false');
    expect(limits()).toHaveAccessibleName(`${t('config.plans_limits')} ${t('config.off')}`);
    expect(limits()).toHaveAccessibleDescription(t('config.plans_limits_help'));
    expect(note()).toBeInTheDocument();

    // off: the limits stay editable and are saved
    await user.clear(routines);
    await user.type(routines, String(before.free_routines + 1));
    await saveCard(t('config.confirm_plans_off_body'));
    expect(db().config.plans).toEqual({ ...before, free_routines: before.free_routines + 1 });

    limits().focus();
    await user.keyboard(' ');
    expect(limits()).toHaveAttribute('aria-checked', 'true');
    expect(limits()).toHaveFocus();
    expect(note()).toBeNull();
    expect(unsaved()).toBe(true);
    expect(db().config.plans.limits_enabled).toBe(false); // nothing is saved before Save
    await user.keyboard('{Enter}');
    expect(limits()).toHaveAttribute('aria-checked', 'false');
    expect(unsaved()).toBe(false);
    await user.keyboard('{Enter}');
    await saveCard(t('config.confirm_plans_body'));
    expect(db().config.plans).toEqual({ ...before, free_routines: before.free_routines + 1, limits_enabled: true });
    expect(db().audit.at(-1)).toMatchObject({ action: 'config.set', target: { type: 'configuration', id: 'plans' } });
    await waitFor(() => expect(limits()).toHaveAttribute('aria-checked', 'true'));
    expect(unsaved()).toBe(false);
  });
  it('a server error on the free plan limits switch shows under it, with focus there', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    await screen.findByText(t('config.plans_title'));
    await user.click(saveIn(t('config.plans_title')));
    const { peopleApi } = await import('./fake-api/api-people');
    const set = peopleApi.config.set;
    peopleApi.config.set = ((key: never, value: object, o?: never) => set(key, { ...value, limits_enabled: undefined } as never, o)) as never;
    try {
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: t('config.confirm') }));
      await waitFor(() => expect(sw(t('config.plans_limits'))).toHaveFocus());
      expect(sw(t('config.plans_limits'))).toHaveAccessibleDescription(`${t('config.plans_limits_help')} ${t('errors.field_required')}`);
    } finally {
      peopleApi.config.set = set;
    }
  });
  it('a server error on one range item lands on the checkbox group, not in a toast', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    const group = await screen.findByRole('group', { name: t('config.free_ranges_legend') });
    await user.click(saveIn(t('config.plans_title')));
    // the stored value gains a range the demo server doesn't know, as if the form were out of date
    const api = await import('./fake-api/api-people');
    const set = api.peopleApi.config.set;
    api.peopleApi.config.set = ((key: never, value: { free_progress_ranges: string[] }, o?: never) => set(key, { ...value, free_progress_ranges: [...value.free_progress_ranges, 'decade'] } as never, o)) as never;
    try {
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: t('config.confirm') }));
      await waitFor(() => expect(group).toHaveAccessibleDescription(expect.stringContaining(t('config.free_ranges_unknown'))));
      await waitFor(() => expect(group).toHaveFocus());
      expect(toasts()).not.toContain(t('config.save_error_invalid'));
    } finally {
      api.peopleApi.config.set = set;
    }
  });
  it('uploads: ranges with units in the description; over the max is refused; a good value is saved', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    const { limits_ranges: r } = db().config;
    const size = await screen.findByLabelText(t('config.limit_labels.photo_max_mb'));
    expect(size).toHaveAccessibleDescription(t('config.limit_range', { ...r.uploads.photo_max_mb, unit: t('config.units.mb') }));
    const total = screen.getByLabelText(t('config.limit_labels.max_photos_total'));
    await user.clear(total);
    await user.type(total, String(r.uploads.max_photos_total.max + 1));
    await user.click(saveIn(t('config.uploads_title')));
    await waitFor(() => expect(total).toHaveFocus());
    expect(total).toHaveAccessibleDescription(expect.stringContaining(t('errors.too_large', { max: r.uploads.max_photos_total.max })));
    await user.clear(total);
    await user.type(total, String(r.uploads.max_photos_total.min));
    await user.click(saveIn(t('config.uploads_title')));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: t('config.confirm') }));
    await expectToast(t('config.toast_saved'));
    expect(db().config.uploads.max_photos_total).toBe(r.uploads.max_photos_total.min);
  });
  it('uploads: the media limits are edited in the same card, each with its range and unit; no 3D model limit (D-22)', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    const { limits_ranges: r } = db().config;
    const units = { image_max_mb: 'config.units.mb', image_min_px: 'config.units.px', video_max_mb: 'config.units.mb', video_max_s: 'config.units.seconds' } as const;
    await screen.findByLabelText(t('config.limit_labels.image_max_mb'));
    expect(screen.queryByLabelText(t('config.limit_labels.glb_max_mb'))).toBeNull();
    for (const [k, unit] of Object.entries(units) as [keyof typeof units, string][]) {
      expect(screen.getByLabelText(t(`config.limit_labels.${k}`))).toHaveAccessibleDescription(t('config.limit_range', { ...r.uploads[k], unit: t(unit as never) }));
    }
    const video = screen.getByLabelText(t('config.limit_labels.video_max_mb'));
    await user.clear(video);
    await user.type(video, String(r.uploads.video_max_mb.min));
    await user.click(saveIn(t('config.uploads_title')));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: t('config.confirm') }));
    await expectToast(t('config.toast_saved'));
    expect(db().config.uploads.video_max_mb).toBe(r.uploads.video_max_mb.min);
  });
  it('a setting missing from the config is left out, not a crash', async () => {
    devSignInAs('admin');
    delete (db().config.limits_ranges.uploads as Partial<Record<string, unknown>>).video_max_s;
    renderScreen(<ConfigScreen />);
    expect(await screen.findByLabelText(t('config.limit_labels.video_max_mb'))).toBeInTheDocument();
    expect(screen.queryByLabelText(t('config.limit_labels.video_max_s'))).toBeNull();
  });
  it('the upload screens check files against the saved upload limits', async () => {
    const c = await adminConfig();
    const ranges = c.limits_ranges.uploads;
    const stricter = { ...c.values.uploads, image_max_mb: ranges.image_max_mb.min, image_min_px: ranges.image_min_px.max, video_max_s: ranges.video_max_s.min };
    await getApi().config.set('uploads', stricter);
    const { uploadLimits: lim } = await getApi().lookups();
    expect(lim.image).toMatchObject({ max_mb: stricter.image_max_mb, min_px: stricter.image_min_px });
    expect(lim.video).toMatchObject({ max_mb: stricter.video_max_mb, max_seconds: stricter.video_max_s });
    expect(Object.keys(lim)).toEqual(['image', 'video']); // D-22: the server takes no 3D models
    const tooBig = { file: new Blob(), facts: { name: 'cover.jpg', type: 'image/jpeg', size_mb: stricter.image_max_mb + 0.5, px: stricter.image_min_px } };
    await expect(getApi().media.upload('flat_bench_press', 'image', tooBig)).rejects.toMatchObject({
      kind: 'validation', fields: { image: { key: 'media.error_image_too_big', params: { max_mb: stricter.image_max_mb } } },
    });
  });
  it('coach limits: help, notes and ranges described; out of range is refused with focus; a good value is saved and audited', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    const { limits_ranges: r } = db().config;
    const help = t('config.coach_help');
    const range = (k: keyof typeof r.coach, unit: string) => t('config.limit_range', { ...r.coach[k], unit: t(unit as never) });
    const daily = await screen.findByLabelText(t('config.limit_labels.daily_messages'));
    expect(daily).toHaveAccessibleDescription(`${help} ${range('daily_messages', 'config.units.messages_per_day')}`);
    expect(screen.getByLabelText(t('config.limit_labels.fixed_replies_per_day')))
      .toHaveAccessibleDescription(`${help} ${t('config.coach_fixed_replies_note')} ${range('fixed_replies_per_day', 'config.units.replies_per_day')}`);
    expect(screen.getByLabelText(t('config.limit_labels.max_output_tokens'))).toHaveAccessibleDescription(`${help} ${range('max_output_tokens', 'config.units.tokens')}`);
    expect(screen.getByLabelText(t('config.limit_labels.monthly_budget_inr')))
      .toHaveAccessibleDescription(`${help} ${t('config.coach_budget_reached_note')} ${range('monthly_budget_inr', 'config.units.rupees')}`);
    const numbers = screen.getAllByRole('spinbutton').map((i) => i.getAttribute('id'));
    expect(numbers.indexOf('f-coach.fixed_replies_per_day')).toBe(numbers.indexOf('f-coach.daily_messages') + 1);
    for (const k of ['price_per_mtok_in_inr', 'price_per_mtok_out_inr'] as const) {
      expect(screen.getByLabelText(t(`config.limit_labels.${k}`))).toHaveAccessibleDescription(`${help} ${t('config.coach_prices_placeholder')} ${range(k, 'config.units.rupees')}`);
    }
    await user.clear(daily);
    await user.type(daily, String(r.coach.daily_messages.max + 1));
    await user.click(saveIn(t('config.coach_title')));
    await waitFor(() => expect(daily).toHaveFocus());
    expect(daily).toHaveAccessibleDescription(expect.stringContaining(t('errors.too_large', { max: r.coach.daily_messages.max })));
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.clear(daily);
    await user.type(daily, String(r.coach.daily_messages.min));
    await user.click(saveIn(t('config.coach_title')));
    const dlg = screen.getByRole('dialog', { name: t('config.confirm_title', { setting: t('config.coach_title') }) });
    expect(dlg).toHaveTextContent(t('config.confirm_coach_body'));
    await user.click(within(dlg).getByRole('button', { name: t('config.confirm') }));
    await expectToast(t('config.toast_saved'));
    expect(db().config.coach.daily_messages).toBe(r.coach.daily_messages.min);
    expect(db().audit.at(-1)).toMatchObject({ action: 'config.set', target: { type: 'configuration', id: 'coach' } });
  });
  it('the demo API checks limits the same way (whole object, server paths and keys)', async () => {
    const c = await adminConfig();
    const limits = { ...c.values.limits, workout: { ...c.values.limits.workout, max_kg: c.limits_ranges.workout.max_kg.max + 1 } };
    await expect(getApi().config.set('limits', limits)).rejects.toMatchObject({
      kind: 'validation', fields: { 'limits.workout.max_kg': { key: 'errors.too_large', params: { max: c.limits_ranges.workout.max_kg.max } } },
    });
    const plans = { ...c.values.plans, free_progress_ranges: [] };
    await expect(getApi().config.set('plans', plans)).rejects.toMatchObject({ fields: { 'plans.free_progress_ranges': { key: 'errors.field_invalid' } } });
    await expect(getApi().config.set('plans', { ...c.values.plans, free_progress_ranges: ['month', 'decade' as never] }))
      .rejects.toMatchObject({ fields: { 'plans.free_progress_ranges[1]': { key: 'errors.field_invalid' } } });
    await expect(getApi().config.set('uploads', { photo_max_mb: c.values.uploads.photo_max_mb } as never))
      .rejects.toMatchObject({ fields: { 'uploads.max_photos_total': { key: 'errors.field_required' } } });
    await expect(getApi().config.set('uploads', 5 as never)).rejects.toMatchObject({ fields: { uploads: { key: 'errors.field_invalid' } } });
    const { coach } = c.values;
    await expect(getApi().config.set('coach', { ...coach, max_output_tokens: c.limits_ranges.coach.max_output_tokens.min - 1 }))
      .rejects.toMatchObject({ fields: { 'coach.max_output_tokens': { key: 'errors.too_small', params: { min: c.limits_ranges.coach.max_output_tokens.min } } } });
    await expect(getApi().config.set('coach', { ...coach, monthly_budget_inr: c.limits_ranges.coach.monthly_budget_inr.max + 1 }))
      .rejects.toMatchObject({ fields: { 'coach.monthly_budget_inr': { key: 'errors.too_large', params: { max: c.limits_ranges.coach.monthly_budget_inr.max } } } });
    await expect(getApi().config.set('coach', { ...coach, fixed_replies_per_day: c.limits_ranges.coach.fixed_replies_per_day.max + 1 }))
      .rejects.toMatchObject({ fields: { 'coach.fixed_replies_per_day': { key: 'errors.too_large', params: { max: c.limits_ranges.coach.fixed_replies_per_day.max } } } });
    const { fixed_replies_per_day: __, ...noFixed } = coach;
    await expect(getApi().config.set('coach', noFixed as never)).rejects.toMatchObject({ fields: { 'coach.fixed_replies_per_day': { key: 'errors.field_required' } } });
    const { daily_messages: _, ...noDaily } = coach;
    await expect(getApi().config.set('coach', noDaily as never)).rejects.toMatchObject({ fields: { 'coach.daily_messages': { key: 'errors.field_required' } } });
    await expect(getApi().config.set('coach', null as never)).rejects.toMatchObject({ fields: { coach: { key: 'errors.field_invalid' } } });
    await expect(getApi().config.set('unknown' as never, 1 as never)).rejects.toMatchObject({ fields: { key: { key: 'errors.field_invalid' } } });
  });
});

describe('app config: own foods and exercises', () => {
  const label = (k: 'max_foods' | 'max_exercises') => t(`config.own_items_labels.${k}`);
  it('help and range with unit described; out of range is refused with focus; lowering warns that nothing is deleted; saved and audited', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    const { own_items: own, limits_ranges: r } = db().config;
    const foods = await screen.findByLabelText(label('max_foods'));
    expect(foods).toHaveAccessibleDescription(`${t('config.own_items_help')} ${t('config.limit_range', { ...r.own_items.max_foods, unit: t('config.units.foods') })}`);
    const exercises = screen.getByLabelText(label('max_exercises'));
    expect(exercises).toHaveAccessibleDescription(expect.stringContaining(t('config.limit_range', { ...r.own_items.max_exercises, unit: t('config.units.exercises') })));
    await user.clear(exercises);
    await user.type(exercises, String(r.own_items.max_exercises.max + 1));
    await user.click(saveIn(t('config.own_items_title')));
    await waitFor(() => expect(exercises).toHaveFocus());
    expect(exercises).toHaveAccessibleDescription(expect.stringContaining(t('errors.too_large', { max: r.own_items.max_exercises.max })));
    expect(screen.queryByRole('dialog')).toBeNull();
    const lower = own.max_foods - 1;
    await user.clear(foods);
    await user.type(foods, String(lower));
    await user.clear(exercises);
    await user.type(exercises, String(own.max_exercises));
    await user.click(saveIn(t('config.own_items_title')));
    const dlg = screen.getByRole('dialog', { name: t('config.confirm_title', { setting: t('config.own_items_title') }) });
    expect(dlg).toHaveAccessibleDescription(`${t('config.own_items_lowered_warning')} ${t('config.confirm_own_items_body')}`);
    await user.click(within(dlg).getByRole('button', { name: t('config.confirm') }));
    await expectToast(t('config.toast_saved'));
    expect(db().config.own_items).toEqual({ max_foods: lower, max_exercises: own.max_exercises });
    expect(db().audit.at(-1)).toMatchObject({ action: 'config.set', target: { type: 'configuration', id: 'own_items' } });
  });
  it('a raise has no warning; a server 422 lands on its field', async () => {
    const c = await adminConfig();
    const raised = { key: 'own_items', value: { ...c.values.own_items, max_foods: c.values.own_items.max_foods + 1 } } as const;
    expect(confirmCopy(raised, c).warning).toBeUndefined();
    expect(lowersOwnItems(c.values.own_items, { ...c.values.own_items, max_exercises: c.values.own_items.max_exercises - 1 })).toBe(true);
    expect(fieldErrorTexts('own_items', { 'own_items.max_foods': { key: 'errors.field_invalid' } }, c)).toEqual({ 'own_items.max_foods': t('config.limit_whole') });
  });
  it('the demo API checks it like the server (range, missing field, not an object)', async () => {
    const c = await adminConfig();
    const own = c.values.own_items;
    const { min } = c.limits_ranges.own_items.max_foods;
    expect(validateNumberSetting('own_items', { ...own, max_foods: min }, c.limits_ranges)).toEqual({});
    await expect(getApi().config.set('own_items', { ...own, max_foods: min - 1 }))
      .rejects.toMatchObject({ fields: { 'own_items.max_foods': { key: 'errors.too_small', params: { min } } } });
    await expect(getApi().config.set('own_items', { max_foods: own.max_foods } as never))
      .rejects.toMatchObject({ fields: { 'own_items.max_exercises': { key: 'errors.field_required' } } });
    await expect(getApi().config.set('own_items', [] as never)).rejects.toMatchObject({ fields: { own_items: { key: 'errors.field_invalid' } } });
  });
  it('read only: labelled values, no Save', async () => {
    devSignInAs('admin');
    const actions = MATRIX.admin.config;
    MATRIX.admin.config = ['view'];
    try {
      renderScreen(<ConfigScreen />);
      const value = await screen.findByText(label('max_foods'), { selector: 'dt' });
      expect(value.nextElementSibling).toHaveTextContent(`${db().config.own_items.max_foods} ${t('config.units.foods')}`);
      expect(screen.queryByRole('button', { name: t('common.save_changes') })).toBeNull();
    } finally {
      MATRIX.admin.config = actions;
    }
  });
});

describe('app config: cards (mockup 2026-12-26)', () => {
  it("each card's Save changes saves only that card; other cards keep their edits", async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    const savedVersion = db().config.min_app_version;
    const audits = db().audit.length;
    const version = await screen.findByLabelText(t('config.min_version_label'));
    await user.clear(version);
    await user.type(version, '9.9.9');
    const admin = screen.getByLabelText(t('config.name_admin'));
    await user.clear(admin);
    await user.type(admin, 'the web');
    await user.click(saveIn(t('config.names_title')));
    const dlg = screen.getByRole('dialog', { name: t('config.confirm_title', { setting: t('config.names_title') }) });
    await user.click(within(dlg).getByRole('button', { name: t('config.confirm') }));
    await expectToast(t('config.toast_saved'));
    expect(db().config.client_names.admin).toBe('the web');
    expect(db().config.min_app_version).toBe(savedVersion);
    expect(db().audit).toHaveLength(audits + 1);
    expect(db().audit.at(-1)).toMatchObject({ target: { id: 'client_names' } });
    expect(version).toHaveValue('9.9.9');
  });
  it('Features has no Save: a switch is confirmed and saved on its own, other edits stay drafts', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    const features = await screen.findByRole('region', { name: t('config.flags_title') });
    expect(within(features).queryByRole('button', { name: t('common.save_changes') })).toBeNull();
    const version = screen.getByLabelText(t('config.min_version_label'));
    const saved = db().config.min_app_version;
    await user.clear(version);
    await user.type(version, '9.9.9');
    await user.click(sw(t('config.form_check_enabled')));
    const dlg = screen.getByRole('dialog', { name: t('config.turn_off_title', { setting: t('config.form_check_enabled') }) });
    await user.click(within(dlg).getByRole('button', { name: t('config.turn_off') }));
    await expectToast(t('config.toast_flag_off', { setting: t('config.form_check_enabled') }));
    expect(db().config.form_check_enabled).toBe(false);
    expect(db().config.min_app_version).toBe(saved);
    expect(version).toHaveValue('9.9.9');
  });
});
