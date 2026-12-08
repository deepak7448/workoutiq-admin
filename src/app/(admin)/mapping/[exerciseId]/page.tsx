import type { Metadata } from 'next';
import { t } from '@/shared/copy';
import { MappingScreen } from '@/features/mapping/components/MappingScreen';

export const metadata: Metadata = { title: t('mapping.title') };

export default async function Page({ params }: { params: Promise<{ exerciseId: string }> }) {
  const { exerciseId } = await params;
  return <MappingScreen exerciseId={exerciseId} />;
}
