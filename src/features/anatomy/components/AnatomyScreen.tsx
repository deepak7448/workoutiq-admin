'use client';
/* Anatomy > 3D body (spec §21 "map anatomical mesh identifiers"; D-22): each muscle's mesh names in the 3D body
   the apps ship, with the 3D preview. Read only for every role: the body can't be uploaded or changed here, so
   there is nothing to type. The muscle table is a server page (25, searchable); the mesh names and the muscles the
   body can select come from the bundled manifest, so ?muscle= and a click on the body work for any muscle. */
import { useCallback, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { t } from '@/shared/copy';
import type { MuscleSelectedDetail } from '@/shared/anatomy/anatomy3d.js';
import { BODY_MESHES, BODY_MODEL, BODY_NAME_RECORD, BODY_NAMES } from '@/shared/anatomy/body';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useQuery } from '@/shared/lib/api/query';
import type { Id } from '@/shared/types/data';
import { NoteBox } from '@/shared/ui/States';
import { muscleParam } from '../lib/params';
import { AnatomyControls } from './AnatomyControls';
import { MeshPreviewCard } from './MeshPreviewCard';
import { MeshTable } from './MeshTable';

export function AnatomyScreen() {
  const asked = muscleParam(useSearchParams());
  const [sel, setSel] = useState<Id | null>(() => (asked && BODY_NAMES.has(asked) ? asked : null));
  // the selected muscle's views turn the body to face it
  const selected = useQuery(sel ? `anatomy:muscle:${sel}` : null, (api, signal) => api.muscles.get(sel ?? '', { signal }));
  const onPick = useCallback((d: MuscleSelectedDetail) => {
    if (!BODY_NAMES.has(d.id)) return;
    setSel(d.id);
    document.querySelector(`[data-mesh-row="${d.id}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }, []);
  const label = t('anatomy.mesh_mapping_title');
  return (
    <div className="screen">
      <PageHeader title={t('anatomy.title')} />
      <AnatomyControls tab="body" />
      <div className="ana-gap"><NoteBox icon="visibility">{t('anatomy.view_only_note')}</NoteBox></div>
      <div className="cols-3">
        <MeshTable sel={sel} label={label} onPreview={setSel} />
        <div className="stack ana-side">
          <MeshPreviewCard versionLabel={t('anatomy.manifest_of', { version: BODY_MODEL.version })} meshes={sel ? BODY_MESHES.get(sel) ?? [] : null}
            views={selected.data?.views} names={BODY_NAME_RECORD} onPick={onPick} />
        </div>
      </div>
    </div>
  );
}
