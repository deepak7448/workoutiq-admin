'use client';
/* Anatomy > Manifest (spec §21 "anatomy manifests"; D-22): every mesh of the 3D body the apps ship, with its
   muscle, side and layer. Generated from the body's file: read only, never typed. */
import { useMemo } from 'react';
import { t } from '@/shared/copy';
import { EXPLORE_STRINGS } from '@/shared/data/copy';
import { BODY_MODEL } from '@/shared/anatomy/body';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useQuery } from '@/shared/lib/api/query';
import type { ManifestStructure } from '@/shared/types/data';
import { CardTitle } from '@/shared/ui/Card';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { LoadState, NoteBox } from '@/shared/ui/States';
import type { Muscle } from '@/shared/types/admin';
import { AnatomyControls } from './AnatomyControls';

const layerLabel = (l: ManifestStructure['layer']) => (l === 'deep' ? EXPLORE_STRINGS.layer_deep : EXPLORE_STRINGS.layer_surface) ?? l;

export function ManifestScreen() {
  const q = useQuery('muscles', (api, signal) => api.muscles.list({ signal }));
  return (
    <div className="screen">
      <PageHeader title={t('anatomy.title')} />
      <AnatomyControls tab="manifest" />
      <LoadState q={q} area="anatomy" shape="list">{(muscles) => <ManifestCard muscles={muscles} />}</LoadState>
    </div>
  );
}

function ManifestCard({ muscles }: { muscles: Muscle[] }) {
  const columns = useMemo<Column<ManifestStructure>[]>(() => {
    const name = new Map(muscles.map((m) => [m.id, m.display_name]));
    return [
      { id: 'mesh', header: t('anatomy.manifest_col_mesh'), rowHeader: true, sortValue: (r) => r.mesh_name, cell: (r) => <span className="mono">{r.mesh_name}</span> },
      { id: 'muscle', header: t('anatomy.mesh_col_muscle'), sortValue: (r) => name.get(r.structure_id) ?? r.display_name, cell: (r) => name.get(r.structure_id) ?? r.display_name },
      { id: 'side', header: t('anatomy.col_side'), cell: (r) => t(r.side === 'left' ? 'anatomy.side_left' : 'anatomy.side_right') },
      { id: 'layer', header: EXPLORE_STRINGS.layer_label ?? '', cell: (r) => layerLabel(r.layer) },
    ];
  }, [muscles]);
  const label = t('anatomy.manifest_title');
  return (
    <section className="card" aria-labelledby="man-h">
      <div className="card-head">
        <CardTitle id="man-h">{label}</CardTitle>
        <span className="cap">{t('anatomy.manifest_count', { n: BODY_MODEL.structures.length })} · {t('anatomy.manifest_of', { version: BODY_MODEL.version })}</span>
      </div>
      <div className="ana-gap"><NoteBox icon="lock">{t('anatomy.manifest_note')}</NoteBox></div>
      <DataTable rows={BODY_MODEL.structures} columns={columns} rowKey={(r) => r.mesh_name} label={label} />
    </section>
  );
}
