'use client';
/* <AnatomyPreview>: the admin's 3D preview. three.js (~600 kB) is split into its own chunk and loaded only on the
   screens that render this, in the browser only (WebGL). */
import dynamic from 'next/dynamic';
import { ts } from '@/shared/copy';
import { Icon } from '@/shared/ui/Icon';
import type { AnatomyPreviewProps } from './AnatomyPreviewInner';

export type { AnatomyPreviewProps };

export const AnatomyPreview = dynamic(() => import('./AnatomyPreviewInner'), {
  ssr: false,
  loading: () => (
    <div className="pv"><div className="s3-cover" role="status"><Icon name="view_in_ar" /><p>{ts('model_3d_loading')}…</p></div></div>
  ),
});
