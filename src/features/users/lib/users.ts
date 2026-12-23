/* Users list filters. The server applies them (search matches name or email, case-insensitive; each select
   narrows by one field), so they are part of the list's query key. */
import type { Plan, UserRole, UserStatus } from '@/shared/types/data';

export interface UserFilters { q: string; plan: '' | Plan; status: '' | UserStatus; role: '' | UserRole }
export const NO_FILTERS: UserFilters = { q: '', plan: '', status: '', role: '' };

export const PLANS: readonly Plan[] = ['free', 'premium'];
export const STATUSES: readonly UserStatus[] = ['active', 'suspended'];
export const ROLES: readonly UserRole[] = ['user', 'admin', 'content_editor', 'support'];

export const hasFilters = (f: UserFilters) => Boolean(f.q.trim() || f.plan || f.status || f.role);

/** The list's query key: one cache entry per filter set. */
export const usersKey = (f: UserFilters) => `users:${JSON.stringify(f)}`;
