'use client';
/* "Preview on the 3D body": primary muscles selected, secondary as related, on the placeholder mannequin.
   AnatomyPreview loads three.js in its own chunk (next/dynamic, ssr: false) and disposes it on unmount. */
import { useMemo } from 'react';
import { t } from '@/shared/copy';
import { AnatomyPreview } from '@/shared/anatomy/AnatomyPreview';
import { CardTitle } from '@/shared/ui/Card';

export function MappingPreview({ primary, secondary, names }: { primary: string[]; secondary: string[]; names?: Record<string, string> }) {
  const highlight = useMemo(() => ({ ids: primary, related: secondary }), [primary, secondary]);
  return (
    <section className="card sticky-top" aria-labelledby="map-pv-h">
      <CardTitle id="map-pv-h">{t('mapping.preview_title')}</CardTitle>
      <AnatomyPreview model="male" highlight={highlight} names={names} />
      <div className="legend">
        <span><i className="sw-pri" />{t('mapping.preview_legend_primary')}</span>
        <span><i className="sw-sec" />{t('mapping.preview_legend_secondary')}</span>
        <span><i className="sw-base" />{t('common.none')}</span>
      </div>
    </section>
  );
}
