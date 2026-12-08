import type { Metadata } from 'next';
import { t } from '@/shared/copy';
import { ExerciseEditor } from '@/features/exercises/components/ExerciseEditor';

export const metadata: Metadata = { title: t('exercises.title') };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ExerciseEditor id={id} />;
}
