import type { Metadata } from 'next';
import { t } from '@/shared/copy';
import { ConfigScreen } from '@/features/config/components/ConfigScreen';

export const metadata: Metadata = { title: t('config.title') };

export default function Page() {
  return <ConfigScreen />;
}
