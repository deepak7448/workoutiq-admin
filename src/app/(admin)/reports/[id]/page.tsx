import type { Metadata } from 'next';
import { t } from '@/shared/copy';
import { ReportDetailScreen } from '@/features/reports/components/ReportDetailScreen';

export const metadata: Metadata = { title: t('reports.detail_title') };

/* The id is untrusted: it only selects a record through the API (unknown ids show "not found"). */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReportDetailScreen id={id} />;
}
