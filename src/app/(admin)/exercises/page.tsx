import type { Metadata } from 'next';
import { Suspense } from 'react';
import { t } from '@/shared/copy';
import { ExercisesScreen } from '@/features/exercises/components/ExercisesScreen';

export const metadata: Metadata = { title: t('exercises.title') };

export default function Page() {
  // the list reads ?muscle= (useSearchParams): the boundary keeps the rest of the page static
  return <Suspense><ExercisesScreen /></Suspense>;
}
