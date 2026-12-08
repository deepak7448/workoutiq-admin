/* Same-origin redirect targets only (?next= after sign-in): a path under one of the admin areas, never a full URL
   or protocol-relative link. Anything else falls back to the dashboard. */
import { AREA_PATHS, areaForPath } from './rbac';

export const HOME = AREA_PATHS.dashboard;

export function safeNext(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string' || raw.length > 300) return HOME;
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return HOME;
  try {
    const base = 'http://admin.local';
    const u = new URL(raw, base);
    if (u.origin !== base) return HOME;
    return areaForPath(u.pathname) ? u.pathname + u.search : HOME;
  } catch {
    return HOME;
  }
}
