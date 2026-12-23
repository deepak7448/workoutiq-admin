/* Role-based access, mirroring the backend. roles.matrix in fitzone-design/data/admin_demo.json (PLAN.md v0.9) is
   the single source: the FastAPI admin endpoints read it at start-up and enforce it on every call; `npm run sync`
   copies only the matrix into src/data/roles_matrix.json, and the UI uses it to hide what a role can't do (nav,
   buttons, routes).

   Rules (roles.rules):
   - The nav shows an area only when the role has `view` on it.
   - Buttons for actions the role doesn't have are hidden, not shown disabled.
   - Opening a blocked area shows access.denied with {area} = the area's nav label. */
import rolesMatrixJson from '@/data/roles_matrix.json';
import type { Action, Area, RoleMatrix, StaffRole } from '@/shared/types/data';

/** An area with a nav item (all but audit, which gates the dashboard's change log). */
export type NavArea = Exclude<Area, 'audit'>;

/** Every nav area in nav order (spec §21). */
export const AREAS: readonly NavArea[] = [
  'dashboard', 'users', 'exercises', 'muscles', 'mapping', 'anatomy', 'media',
  'programs', 'nutrition', 'featured', 'reports', 'subscriptions', 'config',
] as const;

export const STAFF_ROLES: readonly StaffRole[] = ['admin', 'content_editor', 'support'] as const;

export const MATRIX = rolesMatrixJson as RoleMatrix;

export function can(role: StaffRole | null | undefined, area: Area, action: Action): boolean {
  if (!role) return false;
  return (MATRIX[role]?.[area] ?? []).includes(action);
}

export function visibleAreas(role: StaffRole | null | undefined): NavArea[] {
  return AREAS.filter((a) => can(role, a, 'view'));
}

/** Route prefix of each area. Sub-routes (/exercises/new, /users/u_002 …) belong to their area. */
export const AREA_PATHS: Record<NavArea, string> = {
  dashboard: '/dashboard', users: '/users', exercises: '/exercises', muscles: '/muscles', mapping: '/mapping',
  anatomy: '/anatomy', media: '/media', programs: '/programs', nutrition: '/nutrition', featured: '/featured',
  reports: '/reports', subscriptions: '/subscriptions', config: '/config',
};

/** The area a pathname belongs to, or null (sign-in, not found). */
export function areaForPath(pathname: string): NavArea | null {
  const seg = '/' + (pathname.split('/')[1] ?? '');
  return AREAS.find((a) => AREA_PATHS[a] === seg) ?? null;
}
