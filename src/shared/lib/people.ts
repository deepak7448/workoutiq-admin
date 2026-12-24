/* Labels shared by the people & ops screens (users, audit log, config). Pure: copy lookups only. */
import { t } from '@/shared/copy';
import type { Lookups } from '@/shared/lib/api/types';
import type { Id, UserRole } from '@/shared/types/data';

const ROLE_KEYS = {
  user: 'users.role_user',
  admin: 'top_bar.role_admin',
  content_editor: 'top_bar.role_content_editor',
  support: 'top_bar.role_support',
} as const;

/** "User", "Admin", "Content editor", "Support"; "System" for a server task or script. A role the admin doesn't
    know yet shows its id instead of breaking the page. */
export const roleLabel = (r: UserRole | 'system'): string =>
  r === 'system' ? t('common.system') : r in ROLE_KEYS ? t(ROLE_KEYS[r]) : r;

const CONFIG_KEYS = {
  coach_enabled: 'config.coach_enabled',
  form_check_enabled: 'config.form_check_enabled',
  maintenance_message: 'config.maintenance_title',
  min_app_version: 'config.min_version_title',
  client_names: 'config.names_title',
  limits: 'config.limits_title',
  image_sizes: 'config.image_sizes_title',
  plans: 'config.plans_title',
  uploads: 'config.uploads_title',
  coach: 'config.coach_title',
  sandbox_purchase_accounts: 'config.sandbox_title',
  retention: 'config.retention_title',
  own_items: 'config.own_items_title',
  grievance_contact: 'config.grievance_title',
} as const;
export type ConfigSetting = keyof typeof CONFIG_KEYS;
export const isConfigSetting = (id: string): id is ConfigSetting => id in CONFIG_KEYS;

/** Audit target types of a config change: the server's `configuration`, and `config` in older demo entries. */
export const CONFIG_TARGETS: readonly string[] = ['configuration', 'config'];

/** The name of an app-config setting ("AI coach", "Minimum app version"); unknown ids come back as they are. */
export const configLabel = (id: string): string => (isConfigSetting(id) ? t(CONFIG_KEYS[id]) : id);

/** Narrow an untrusted value (a select's value, a URL param) to one of the allowed options; anything else is ''
    ("All"). */
export function pickOption<T extends string>(allowed: readonly T[], v: string): '' | T {
  return (allowed as readonly string[]).includes(v) ? (v as T) : '';
}

/** A staff member's name for a line (uploads, assignees). Never their email: null id = the system or a closed
    account; a staff member with no name set says so. */
export function staffName(people: Lookups['people'], id: Id | null): string {
  if (!id) return t('common.no_person');
  const name = people[id]?.name;
  return name ?? t('common.unnamed_staff');
}
