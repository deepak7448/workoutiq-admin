import type { Metadata } from 'next';
import { Suspense } from 'react';
import { t } from '@/shared/copy';
import { AnatomyScreen } from '@/features/anatomy/components/AnatomyScreen';
import Loading from '../loading';

export const metadata: Metadata = { title: t('anatomy.title') };

/* The screen reads ?model= / ?upload= on the client, so it sits in a Suspense boundary (the page stays static). */
export default function Page() {
  return <Suspense fallback={<Loading />}><AnatomyScreen /></Suspense>;
}
