import type { ReportStatus } from '@/shared/types/data';
import { Tag } from '@/shared/ui/Tag';
import { statusLabel } from '../lib/reports';

export function ReportStatusTag({ status }: { status: ReportStatus }) {
  if (status === 'resolved') return <Tag icon="check_circle" tone="ok">{statusLabel(status)}</Tag>;
  return <Tag icon={status === 'open' ? 'radio_button_unchecked' : 'pending'}>{statusLabel(status)}</Tag>;
}
