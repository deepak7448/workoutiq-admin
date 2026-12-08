import type { Metadata } from 'next';
import { t } from '@/shared/copy';
import { ExerciseEditor } from '@/features/exercises/components/ExerciseEditor';

export const metadata: Metadata = { title: t('exercises.new_title') };

export default function Page() {
  return <ExerciseEditor id={null} />;
}
