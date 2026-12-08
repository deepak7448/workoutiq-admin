import type { Metadata } from 'next';
import { t } from '@/shared/copy';
import { DashboardScreen } from '@/features/dashboard/components/DashboardScreen';

export const metadata: Metadata = { title: t('dashboard.title') };

export default function Page() {
  return <DashboardScreen />;
}
