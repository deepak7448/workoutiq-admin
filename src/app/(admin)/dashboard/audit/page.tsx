import type { Metadata } from 'next';
import { t } from '@/shared/copy';
import { AuditLogScreen } from '@/features/dashboard/components/AuditLogScreen';

export const metadata: Metadata = { title: t('audit_log.title') };

export default function Page() {
  return <AuditLogScreen />;
}
