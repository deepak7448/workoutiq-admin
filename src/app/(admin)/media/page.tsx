import type { Metadata } from 'next';
import { t } from '@/shared/copy';
import { MediaScreen } from '@/features/media/components/MediaScreen';

export const metadata: Metadata = { title: t('media.title') };

export default function Page() {
  return <MediaScreen />;
}
