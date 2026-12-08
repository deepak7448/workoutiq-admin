import type { Metadata } from 'next';
import { t } from '@/shared/copy';
import { ReportsScreen } from '@/features/reports/components/ReportsScreen';

export const metadata: Metadata = { title: t('reports.title') };

export default function Page() {
  return <ReportsScreen />;
}
