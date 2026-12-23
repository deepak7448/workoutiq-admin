'use client';
/* Anatomy > 3D body (spec §21 "map anatomical mesh identifiers"; D-22): each muscle's mesh names in the 3D body
   the apps ship, with the 3D preview. Read only for every role: the body can't be uploaded or changed here, so
   there is nothing to type. The muscle list comes from the server; the mesh names from the bundled body. */
import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { t } from '@/shared/copy';
import type { MuscleSelectedDetail } from '@/shared/anatomy/anatomy3d.js';
import { BODY_MESHES, BODY_MODEL } from '@/shared/anatomy/body';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useQuery } from '@/shared/lib/api/query';
import type { Muscle } from '@/shared/types/admin';
import type { Id } from '@/shared/types/data';
import { LoadState, NoteBox } from '@/shared/ui/States';
import { muscleParam } from '../lib/params';
import { AnatomyControls } from './AnatomyControls';
import { MeshPreviewCard } from './MeshPreviewCard';
import { MeshTable } from './MeshTable';

export function AnatomyScreen() {
  const q = useQuery('muscles', (api, signal) => api.muscles.list({ signal }));
  return (
    <div className="screen">
      <PageHeader title={t('anatomy.title')} />
      <AnatomyControls tab="body" />
      <div className="ana-gap"><NoteBox icon="visibility">{t('anatomy.view_only_note')}</NoteBox></div>
      <LoadState q={q} area="anatomy" shape="cards">{(muscles) => <BodyMeshes muscles={muscles} />}</LoadState>
    </div>
  );
}

function BodyMeshes({ muscles }: { muscles: Muscle[] }) {
  const asked = muscleParam(useSearchParams());
  const [sel, setSel] = useState<Id | null>(() => (asked && muscles.some((m) => m.id === asked) ? asked : null));
  const byId = useMemo(() => new Map(muscles.map((m) => [m.id, m])), [muscles]);
  const names = useMemo(() => Object.fromEntries(muscles.map((m) => [m.id, m.display_name])), [muscles]);
  const meshes = useMemo(() => (sel ? BODY_MESHES.get(sel) ?? [] : null), [sel]);
  const onPick = useCallback((d: MuscleSelectedDetail) => {
    if (!byId.has(d.id)) return;
    setSel(d.id);
    document.querySelector(`[data-mesh-row="${d.id}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }, [byId]);
  const label = t('anatomy.mesh_mapping_title');
  const version = t('anatomy.manifest_of', { version: BODY_MODEL.version });
  return (
    <div className="cols-3">
      <MeshTable muscles={muscles} mapping={BODY_MESHES} sel={sel} label={label} onPreview={setSel} />
      <div className="stack ana-side">
        <MeshPreviewCard versionLabel={version} meshes={meshes} views={sel ? byId.get(sel)?.views : undefined} names={names} onPick={onPick} />
      </div>
    </div>
  );
}
