'use client';
/* The 3D preview beside the mesh-ID table: the selected muscle's mesh names lit on this model, a caption that names
   the version and what was found / not found in the 3D model, and click-to-select (the body picks the muscle's row).
   three.js loads in its own chunk (AnatomyPreview: next/dynamic, ssr false) and is disposed when the route unmounts. */
import { useCallback, useMemo, useState } from 'react';
import { t } from '@/shared/copy';
import { AnatomyPreview } from '@/shared/anatomy/AnatomyPreview';
import type { BodyView, MuscleSelectedDetail } from '@/shared/anatomy/anatomy3d.js';
import { CardTitle } from '@/shared/ui/Card';

interface Props {
  versionLabel: string;
  /** The selected muscle's meshes (null = nothing selected). Memoised by the caller. */
  meshes: string[] | null;
  views?: BodyView[];
  /** Muscle id -> display name (memoised by the caller). */
  names: Record<string, string>;
  onPick: (d: MuscleSelectedDetail) => void;
}

export function MeshPreviewCard({ versionLabel, meshes, views, names, onPick }: Props) {
  const [unknown, setUnknown] = useState<{ for: string[] | null; names: string[] }>({ for: null, names: [] });
  const onUnknownMeshes = useCallback((names: string[]) => setUnknown({ for: meshes, names }), [meshes]);
  const caption = useMemo(() => {
    if (!meshes) return versionLabel;
    if (!meshes.length) return `${versionLabel} · ${t('common.mesh_none')}`;
    const miss = unknown.for === meshes ? unknown.names : [];
    const missSet = new Set(miss);
    const found = meshes.filter((n) => !missSet.has(n));
    return [
      versionLabel,
      found.length ? t('anatomy.preview_showing', { list: found.join(', ') }) : '',
      miss.length ? t('anatomy.preview_not_in_model', { list: miss.join(', ') }) : '',
    ].filter(Boolean).join(' · ');
  }, [meshes, unknown, versionLabel]);

  return (
    <section className="card" aria-labelledby="mesh-pv-h">
      <CardTitle id="mesh-pv-h">{t('anatomy.mesh_preview')}</CardTitle>
      <AnatomyPreview meshes={meshes ?? undefined} caption={caption} names={names} showFrom={views} onPick={onPick} onUnknownMeshes={onUnknownMeshes} />
      <div className="legend">
        <span><i className="sw-pri" />{t('anatomy.mesh_preview')}</span>
        <span><i className="sw-base" />{t('common.none')}</span>
      </div>
      <p className="help ana-top-sm">{t('anatomy.preview_pick_hint')}</p>
    </section>
  );
}
