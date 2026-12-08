/* Dates, times, sizes and labels, formatted the same way as the prototype (fitzone-admin-v1.html).
   Sample data is in IST (+05:30); date-only fields are YYYY-MM-DD (admin_demo.json conventions). */
import { ADMIN_DEMO } from '@/shared/data/admin';
import { tk, t } from '@/shared/copy';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-06" or an ISO timestamp -> "6 Dec 2026". */
export function fmtDate(s: string | null | undefined): string {
  if (!s) return '';
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return String(s);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** "2026-12-05T20:14:00+05:30" -> "20:14" (the local IST time as written). */
export function fmtTime(s: string | null | undefined): string {
  return String(s || '').slice(11, 16);
}

/** Date and time, as in the audit log. */
export function fmtWhen(s: string): string {
  return t('dashboard.audit_when', { date: fmtDate(s), time: fmtTime(s) });
}

/** The demo's "today" (admin_demo.json as_of). Featured states and dates compare against it, so the sample data
    reads the same on any day. */
export const TODAY = ADMIN_DEMO.as_of;

/** Now as an IST timestamp like the sample data ("2026-12-07T10:20:00+05:30"). */
export function nowIst(now = Date.now()): string {
  return new Date(now + 5.5 * 3600e3).toISOString().slice(0, 19) + '+05:30';
}

/** snake_case id -> "Sentence case" label, for ids that have no display name in the data (categories, levels). */
export function human(id: string | null | undefined): string {
  return String(id || '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
}

/** File size in MB -> "18 MB" / "1.2 MB" / "80 KB". */
export function fmtSize(mb: number | null | undefined): string {
  if (mb == null) return '';
  if (mb < 0.1) return `${Math.max(1, Math.round(mb * 1024))} KB`;
  return `${Math.round(mb * 10) / 10} MB`;
}

export const bytesToMb = (b: number) => Math.round((b / (1024 * 1024)) * 10) / 10;

/** Nav label of an area (copy_admin nav.*). */
export const areaLabel = (area: string) => tk(`nav.${area}`);
