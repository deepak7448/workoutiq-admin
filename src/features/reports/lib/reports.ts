/* User reports: labels, filters and the status flow (pure). Open -> Start review -> In review -> Mark resolved
   (needs a note) -> Resolved -> Reopen -> Open. */
import { t } from '@/shared/copy';
import type { ReportView } from '@/shared/lib/api/types';
import type { Area, ReportStatus, ReportType } from '@/shared/types/data';

export const TYPES: readonly ReportType[] = ['content_error', 'bug', 'coach_answer'];
export const STATUSES: readonly ReportStatus[] = ['open', 'in_review', 'resolved'];

const TYPE_KEY = { content_error: 'reports.type_content_error', bug: 'reports.type_bug', coach_answer: 'reports.type_coach_answer' } as const;
const STATUS_KEY = { open: 'reports.status_open', in_review: 'reports.status_in_review', resolved: 'reports.status_resolved' } as const;
export const typeLabel = (v: ReportType) => t(TYPE_KEY[v]);
export const statusLabel = (v: ReportStatus) => t(STATUS_KEY[v]);

export interface ReportFilters { type: '' | ReportType; status: '' | ReportStatus }
export const NO_FILTERS: ReportFilters = { type: '', status: '' };

export function filterReports(rows: ReportView[], f: ReportFilters): ReportView[] {
  if (!f.type && !f.status) return rows;
  return rows.filter((r) => (!f.type || r.type === f.type) && (!f.status || r.status === f.status));
}

/** The one next step from each status: its button copy, target status, toast and icon. */
export const NEXT: Record<ReportStatus, {
  to: ReportStatus;
  label: 'reports.start_review' | 'reports.mark_resolved' | 'reports.reopen';
  toast: 'reports.toast_review_started' | 'reports.toast_resolved' | 'reports.toast_reopened';
  icon: 'play_arrow' | 'task_alt' | 'undo';
}> = {
  open: { to: 'in_review', label: 'reports.start_review', toast: 'reports.toast_review_started', icon: 'play_arrow' },
  in_review: { to: 'resolved', label: 'reports.mark_resolved', toast: 'reports.toast_resolved', icon: 'task_alt' },
  resolved: { to: 'open', label: 'reports.reopen', toast: 'reports.toast_reopened', icon: 'undo' },
};

/** The admin area that edits a reported item, or null when the item type has no screen. */
export function itemArea(type: string): Area | null {
  return type === 'exercise' ? 'exercises' : type === 'food' ? 'nutrition' : type === 'program' ? 'programs' : null;
}
