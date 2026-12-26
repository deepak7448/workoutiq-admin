/* Recent activity on a user's page: each account event's line and icon (API.md §19 "User page"). An action this
   admin doesn't know yet (a newer server) still shows, as "Account changed". */
import { t, type CopyKey } from '@/shared/copy';
import type { UserEvent } from '@/shared/lib/api/types';
import type { IconName, Tone } from '@/shared/ui/Icon';

const EVENTS: Record<string, { label: CopyKey; icon: IconName; tone: Tone }> = {
  sign_in: { label: 'users.event_sign_in', icon: 'login', tone: 'green' },
  'user.suspend': { label: 'users.event_user_suspend', icon: 'block', tone: 'red' },
  'user.restore': { label: 'users.event_user_restore', icon: 'settings_backup_restore', tone: 'green' },
  'user.role': { label: 'users.event_user_role', icon: 'shield_check', tone: 'accent' },
  'user.password_reset': { label: 'users.event_user_password_reset', icon: 'key', tone: 'gold' },
  'password.reset': { label: 'users.event_password_reset', icon: 'key', tone: 'gold' },
  'password.change': { label: 'users.event_password_change', icon: 'key', tone: 'gold' },
  'email.change': { label: 'users.event_email_change', icon: 'mail', tone: 'violet' },
  'google.link': { label: 'users.event_google_link', icon: 'link', tone: 'violet' },
  'staff.create': { label: 'users.event_staff_create', icon: 'person_add', tone: 'accent' },
};
const OTHER = { label: 'users.event_other', icon: 'history', tone: 'neutral' } as const;

// own keys only: an action named like an Object method must not match it
export const eventLook = (action: string) => (Object.hasOwn(EVENTS, action) ? EVENTS[action] : OTHER);

/** Who did it: a staff member by name, the person themselves, or the system. */
export function eventWho(e: UserEvent): string {
  if (e.by === 'self') return t('users.event_by_self');
  if (e.by === 'system') return t('common.system');
  return e.who_name ? t('users.event_by_staff', { name: e.who_name }) : t('users.event_by_staff_unnamed');
}
