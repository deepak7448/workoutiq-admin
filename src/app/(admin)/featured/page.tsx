import type { Metadata } from 'next';
import { FeaturedScreen } from '@/features/featured/components/FeaturedScreen';
import { t } from '@/shared/copy';

export const metadata: Metadata = { title: t('featured.title') };

export default function Page() {
  return <FeaturedScreen />;
}
