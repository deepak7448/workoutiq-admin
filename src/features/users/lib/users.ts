/* Users list filters. The server applies them (search: an exact email when it has "@", else part of the name; each
   select narrows by one field). */
import type { LastActive } from '@/shared/lib/api/types';
import type { Plan, UserRole, UserStatus } from '@/shared/types/data';

export interface UserFilters { q: string; plan: '' | Plan; status: '' | UserStatus; role: '' | UserRole; last_active: '' | LastActive }
export const NO_FILTERS: UserFilters = { q: '', plan: '', status: '', role: '', last_active: '' };

export const PLANS: readonly Plan[] = ['free', 'premium'];
export const STATUSES: readonly UserStatus[] = ['active', 'suspended'];
export const ROLES: readonly UserRole[] = ['user', 'admin', 'content_editor', 'support'];
export const LAST_ACTIVE: readonly LastActive[] = ['7d', '30d', 'over_30d', 'never'];

export const hasFilters = (f: UserFilters) => Boolean(f.q.trim() || f.plan || f.status || f.role || f.last_active);
