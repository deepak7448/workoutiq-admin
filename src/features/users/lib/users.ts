/* Users list filters. The server applies them (search: an exact email when it has "@", else part of the name; each
   select narrows by one field). */
import type { LastActive } from '@/shared/lib/api/types';
import { roleLabel } from '@/shared/lib/people';
import { can } from '@/shared/lib/rbac';
import type { Session } from '@/shared/types/admin';
import type { AdminUser, Plan, UserRole, UserStatus } from '@/shared/types/data';

export interface UserFilters { q: string; plan: '' | Plan; status: '' | UserStatus; role: '' | UserRole; last_active: '' | LastActive }
export const NO_FILTERS: UserFilters = { q: '', plan: '', status: '', role: '', last_active: '' };

export const PLANS: readonly Plan[] = ['free', 'premium'];
export const STATUSES: readonly UserStatus[] = ['active', 'suspended'];
export const ROLES: readonly UserRole[] = ['user', 'admin', 'content_editor', 'support'];
/** The role select's options (Users filter, User details). */
export const ROLE_OPTIONS = ROLES.map((v) => ({ value: v, label: roleLabel(v) }));
export const LAST_ACTIVE: readonly LastActive[] = ['7d', '30d', 'over_30d', 'never'];

export const hasFilters = (f: UserFilters) => Boolean(f.q.trim() || f.plan || f.status || f.role || f.last_active);

/** What the signed-in person may do on this account, mirroring the server's rules (API.md §19), so only doable
    actions are shown. Suspend / Restore and Reset password: users.edit, not your own account, a staff account only
    by an admin; a suspended account can't reset its password. Role: admins only, not their own. Delete: users.delete,
    app users only. A plan comes from the store subscriptions, so it isn't changed here. */
export function userActions(me: Session, u: AdminUser) {
  const self = u.id === me.userId;
  const status = can(me.role, 'users', 'edit') && !self && (u.role === 'user' || me.role === 'admin');
  return {
    status,
    reset: status && u.status === 'active',
    role: me.role === 'admin' && !self,
    delete: can(me.role, 'users', 'delete') && u.role === 'user',
  };
}
export type UserActions = ReturnType<typeof userActions>;
