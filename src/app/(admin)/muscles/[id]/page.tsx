import type { Metadata } from 'next';
import { t } from '@/shared/copy';
import { MuscleEditor } from '@/features/muscles/components/MuscleEditor';

export const metadata: Metadata = { title: t('muscles.title') };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MuscleEditor id={id} />;
}
