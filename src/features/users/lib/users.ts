/* Users list filters (pure). Search matches name or email, case-insensitive; each select narrows by one field. */
import type { AdminUser, Plan, UserRole, UserStatus } from '@/shared/types/data';

export interface UserFilters { q: string; plan: '' | Plan; status: '' | UserStatus; role: '' | UserRole }
export const NO_FILTERS: UserFilters = { q: '', plan: '', status: '', role: '' };

export const PLANS: readonly Plan[] = ['free', 'premium'];
export const STATUSES: readonly UserStatus[] = ['active', 'suspended'];
export const ROLES: readonly UserRole[] = ['user', 'admin', 'content_editor', 'support'];

export const hasFilters = (f: UserFilters) => Boolean(f.q.trim() || f.plan || f.status || f.role);

export function filterUsers(users: AdminUser[], f: UserFilters): AdminUser[] {
  const q = f.q.trim().toLowerCase();
  if (!hasFilters(f)) return users;
  return users.filter((u) => (!q || u.display_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
    && (!f.plan || u.plan === f.plan) && (!f.status || u.status === f.status) && (!f.role || u.role === f.role));
}
