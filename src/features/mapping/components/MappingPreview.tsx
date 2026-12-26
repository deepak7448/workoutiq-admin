'use client';
/* "Preview on the 3D body" (user mockup 2026-12-26): primary muscles selected, secondary as related, full screen
   allowed, then the legend. AnatomyPreview loads three.js in its own chunk (next/dynamic, ssr: false) and disposes it
   on unmount. */
import { useMemo } from 'react';
import { t } from '@/shared/copy';
import { AnatomyPreview } from '@/shared/anatomy/AnatomyPreview';
import { BODY_NAME_RECORD } from '@/shared/anatomy/body';
import { Card } from '@/shared/ui/Card';

export function MappingPreview({ primary, secondary }: { primary: string[]; secondary: string[] }) {
  const highlight = useMemo(() => ({ ids: primary, related: secondary }), [primary, secondary]);
  return (
    <Card className="mu-card map-pv sticky-top" icon="view_in_ar" tone="accent" title={t('mapping.preview_title')} titleId="map-pv-h">
      <AnatomyPreview highlight={highlight} names={BODY_NAME_RECORD} fullscreen />
      <div className="legend">
        <span><i className="sw-pri" />{t('mapping.preview_legend_primary')}</span>
        <span><i className="sw-sec" />{t('mapping.preview_legend_secondary')}</span>
        <span><i className="sw-base" />{t('common.none')}</span>
      </div>
    </Card>
  );
}
