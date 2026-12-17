/* Role-based access, mirroring the backend. admin_demo.json roles.matrix (PLAN.md v0.9) is the single source:
   the FastAPI admin endpoints enforce the same matrix server-side, the mock API enforces it on every call
   (src/shared/lib/api/mock), and the UI uses it to hide what a role can't do (nav, buttons, routes).

   Rules (roles.rules):
   - The nav shows an area only when the role has `view` on it.
   - Buttons for actions the role doesn't have are hidden, not shown disabled.
   - Opening a blocked area shows access.denied with {area} = the area's nav label. */
import { ADMIN_DEMO } from '@/shared/data/admin';
import type { Action, Area, StaffRole } from '@/shared/types/data';

/** An area with a nav item (all but audit, which gates the dashboard's change log). */
export type NavArea = Exclude<Area, 'audit'>;

/** Every nav area in nav order (spec §21). */
export const AREAS: readonly NavArea[] = [
  'dashboard', 'users', 'exercises', 'muscles', 'mapping', 'anatomy', 'media',
  'programs', 'nutrition', 'featured', 'reports', 'subscriptions', 'config',
] as const;

export const STAFF_ROLES: readonly StaffRole[] = ['admin', 'content_editor', 'support'] as const;

export const MATRIX = ADMIN_DEMO.roles.matrix;

export function can(role: StaffRole | null | undefined, area: Area, action: Action): boolean {
  if (!role) return false;
  return (MATRIX[role]?.[area] ?? []).includes(action);
}

export function visibleAreas(role: StaffRole | null | undefined): NavArea[] {
  return AREAS.filter((a) => can(role, a, 'view'));
}

export class ForbiddenError extends Error {
  readonly area: Area;
  readonly action: Action;
  constructor(area: Area, action: Action, role: StaffRole | null) {
    super(`RBAC: ${role ?? 'signed-out'} can't ${action} ${area}`);
    this.area = area;
    this.action = action;
  }
}

/** Throws ForbiddenError unless the role may do this. Every mock-API mutation calls it first. */
export function assertCan(role: StaffRole | null | undefined, area: Area, action: Action): void {
  if (!can(role, area, action)) throw new ForbiddenError(area, action, role ?? null);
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
