import type { Metadata } from 'next';
import { Suspense } from 'react';
import { t } from '@/shared/copy';
import { ManifestScreen } from '@/features/anatomy/components/ManifestScreen';
import Loading from '../../loading';

export const metadata: Metadata = { title: t('anatomy.manifest_title') };

export default function Page() {
  return <Suspense fallback={<Loading />}><ManifestScreen /></Suspense>;
}
