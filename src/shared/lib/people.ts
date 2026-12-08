/* Labels shared by the people & ops screens (users, audit log, config). Pure: copy lookups only. */
import { t } from '@/shared/copy';
import type { UserRole } from '@/shared/types/data';

const ROLE_KEYS = {
  user: 'users.role_user',
  admin: 'top_bar.role_admin',
  content_editor: 'top_bar.role_content_editor',
  support: 'top_bar.role_support',
} as const;

/** "User", "Admin", "Content editor", "Support". */
export const roleLabel = (r: UserRole): string => t(ROLE_KEYS[r]);

const CONFIG_KEYS = {
  coach_enabled: 'config.coach_enabled',
  form_check_enabled: 'config.form_check_enabled',
  maintenance_message: 'config.maintenance_title',
  min_app_version: 'config.min_version_title',
} as const;
export type ConfigSetting = keyof typeof CONFIG_KEYS;
export const isConfigSetting = (id: string): id is ConfigSetting => id in CONFIG_KEYS;

/** The name of an app-config setting ("AI coach", "Minimum app version"); unknown ids come back as they are. */
export const configLabel = (id: string): string => (isConfigSetting(id) ? t(CONFIG_KEYS[id]) : id);

/** Narrow an untrusted value (a select's value, a URL param) to one of the allowed options; anything else is ''
    ("All"). */
export function pickOption<T extends string>(allowed: readonly T[], v: string): '' | T {
  return (allowed as readonly string[]).includes(v) ? (v as T) : '';
}
