import type { Metadata } from 'next';
import { Suspense } from 'react';
import { t } from '@/shared/copy';
import { MeshMappingScreen } from '@/features/anatomy/components/MeshMappingScreen';
import Loading from '../../loading';

export const metadata: Metadata = { title: t('anatomy.mesh_mapping_title') };

export default function Page() {
  return <Suspense fallback={<Loading />}><MeshMappingScreen /></Suspense>;
}
