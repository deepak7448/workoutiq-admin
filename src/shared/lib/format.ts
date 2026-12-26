/* Dates, times, sizes and labels, formatted the same way as the prototype (fitzone-admin-v1.html).
   The server sends times in IST (+05:30) and date-only fields as YYYY-MM-DD. */
import { t } from '@/shared/copy';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-06" or an ISO timestamp -> "6 Dec 2026". */
export function fmtDate(s: string | null | undefined): string {
  if (!s) return '';
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return String(s);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

const IST_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }); // en-CA writes YYYY-MM-DD
const RELATIVE = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const DAY_MS = 86_400_000;

/** Today's date in IST (the server's dates are IST), as YYYY-MM-DD. */
export const todayIst = (): string => IST_DAY.format(new Date());

/** How long ago a date was, counted in whole IST days: "today", "yesterday", "5 days ago", "3 weeks ago",
    "2 months ago", "last year". Pass `today` to compare against a fixed day (a list formats many rows at once). */
export function fmtAgo(s: string, today: string = todayIst()): string {
  const days = Math.round((Date.parse(today.slice(0, 10)) - Date.parse(s.slice(0, 10))) / DAY_MS);
  if (Number.isNaN(days)) return fmtDate(s);
  if (days < 7) return RELATIVE.format(-days, 'day');
  if (days < 30) return RELATIVE.format(-Math.floor(days / 7), 'week');
  if (days < 365) return RELATIVE.format(-Math.floor(days / 30), 'month');
  return RELATIVE.format(-Math.floor(days / 365), 'year');
}

/** "2026-12-05T20:14:00+05:30" -> "20:14" (the local IST time as written). */
export function fmtTime(s: string | null | undefined): string {
  return String(s || '').slice(11, 16);
}

/** Date and time, as in the audit log. */
export function fmtWhen(s: string): string {
  return t('dashboard.audit_when', { date: fmtDate(s), time: fmtTime(s) });
}

const MOMENT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** A moment on this computer's clock -> "27 Dec 2026, 17:53" (when the page last read its data). */
export const fmtMoment = (d: Date): string => MOMENT.format(d);

const NUMBER = new Intl.NumberFormat('en-GB');

/** 1248 -> "1,248" (KPI tiles and charts). */
export const fmtNum = (n: number): string => NUMBER.format(n);

const PERCENT_CHANGE = new Intl.NumberFormat('en-GB', { signDisplay: 'exceptZero', maximumFractionDigits: 1 });

/** 6.8 -> "+6.8%", -2.5 -> "-2.5%", 0 -> "0%" (a change against the previous period). */
export const fmtChange = (pct: number): string => `${PERCENT_CHANGE.format(pct)}%`;

/** "Deepak Kumar" -> "DK", "deepak" -> "D": avatars show initials, never a photo (none is stored). */
export function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';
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


/** A picker option's label: drafts say so ("Flat bench press (Draft)"). */
export const draftLabel = (name: string, draft: boolean) => (draft ? `${name} (${t('common.draft_tag')})` : name);
