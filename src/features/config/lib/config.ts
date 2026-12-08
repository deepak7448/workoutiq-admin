/* App config changes: one setting per change, each with a confirm step (title, body, button, toast). Pure. */
import { t } from '@/shared/copy';
import type { AppConfig } from '@/shared/types/data';
import { configLabel } from '@/shared/lib/people';

export type Flag = 'coach_enabled' | 'form_check_enabled';
export const FLAGS: readonly Flag[] = ['coach_enabled', 'form_check_enabled'];
export const FLAG_HELP = { coach_enabled: 'config.coach_enabled_helper', form_check_enabled: 'config.form_check_enabled_helper' } as const;

export type Change =
  | { key: Flag; value: boolean }
  | { key: 'maintenance_message'; value: string }
  | { key: 'min_app_version'; value: string };

export interface ConfirmCopy { title: string; body: string; confirm: string; toast: string; icon: 'toggle_on' | 'toggle_off' | 'check' }

export function confirmCopy(c: Change): ConfirmCopy {
  const setting = configLabel(c.key);
  if (c.key === 'maintenance_message' || c.key === 'min_app_version') {
    const body = c.key === 'min_app_version'
      ? t('config.confirm_min_version_body', { version: c.value })
      : t(c.value ? 'config.confirm_maintenance_body' : 'config.confirm_maintenance_clear_body');
    return { title: t('config.confirm_title', { setting }), body, confirm: t('config.confirm'), toast: t('config.toast_saved'), icon: 'check' };
  }
  const on = c.value;
  return {
    title: t(on ? 'config.turn_on_title' : 'config.turn_off_title', { setting }),
    body: t('config.confirm_flag_body', { setting, value: t(on ? 'config.on' : 'config.off').toLowerCase() }),
    confirm: t(on ? 'config.turn_on' : 'config.turn_off'),
    toast: t(on ? 'config.toast_flag_on' : 'config.toast_flag_off', { setting }),
    icon: on ? 'toggle_on' : 'toggle_off',
  };
}

/** Text settings the form holds, from the saved config. */
export const textValues = (c: AppConfig) => ({ maintenance_message: c.maintenance_message, min_app_version: c.min_app_version });
