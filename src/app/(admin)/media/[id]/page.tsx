import type { Metadata } from 'next';
import { t } from '@/shared/copy';
import { MediaDetail } from '@/features/media/components/MediaDetail';

export const metadata: Metadata = { title: t('media.title') };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MediaDetail id={id} />;
}
