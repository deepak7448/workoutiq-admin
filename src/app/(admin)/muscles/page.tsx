import type { Metadata } from 'next';
import { t } from '@/shared/copy';
import { MusclesScreen } from '@/features/muscles/components/MusclesScreen';

export const metadata: Metadata = { title: t('muscles.title') };

export default function Page() {
  return <MusclesScreen />;
}
