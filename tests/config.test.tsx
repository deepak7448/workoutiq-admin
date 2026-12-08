import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { t } from '@/shared/copy';
import { ConfigScreen } from '@/features/config/components/ConfigScreen';
import { setMode } from '@/shared/lib/api/connection';
import { devSignInAs } from '@/shared/lib/api/mock/server';
import { AdminShell } from '@/shared/layout/AdminShell';
import { db, expectToast, renderScreen } from './helpers/people';
import { nav } from './helpers/next';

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
    expect(db().audit.at(-1)).toMatchObject({ action: 'config.edit', target: { id: 'coach_enabled' } });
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
    const applyBtns = () => screen.getAllByRole('button', { name: t('config.confirm') });
    await user.click(applyBtns()[1]);
    expect(screen.getByText(t('config.min_version_format'))).toBeInTheDocument();
    expect(field).toHaveFocus();
    await expectToast(t('toast.invalid_one'));
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.type(field, '.4');
    await user.click(applyBtns()[1]);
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
    await user.click(screen.getAllByRole('button', { name: t('config.confirm') })[0]);
    expect(screen.getByText(t('config.maintenance_too_long', { max }))).toBeInTheDocument();
    await user.clear(area);
    await user.click(screen.getAllByRole('button', { name: t('config.confirm') })[0]);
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
