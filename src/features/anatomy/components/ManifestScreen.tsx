'use client';
/* Anatomy models > Manifest (prototype 6a, spec §21 "update anatomy manifests"): a version's mesh names, generated
   from its file's objects. Read only: a manifest changes by uploading a new file, never by typing. */
import { useMemo } from 'react';
import { t } from '@/shared/copy';
import { useCan } from '@/features/auth/components/Can';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useQuery } from '@/shared/lib/api/query';
import type { ManifestView } from '@/shared/lib/api/types';
import { sideOfMesh } from '@/shared/lib/domain/anatomy';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { LinkButton } from '@/shared/ui/LinkButton';
import { EmptyState, LoadState, NoteBox } from '@/shared/ui/States';
import type { ModelVersion } from '@/shared/types/admin';
import type { BodyModel } from '@/shared/types/data';
import { CardTitle } from '@/shared/ui/Card';
import { anatomyHref } from '../lib/params';
import { shownVersion, useAnatomyBase, useAnatomyParams, useMuscleIndex, type AnatomyBase } from '../lib/useAnatomy';
import { layerColLabel, layerLabel, modelLabel, verLabel, type NameOf } from '../lib/view';
import { AnatomyControls } from './AnatomyControls';
import { None } from './None';

type Row = ManifestView['rows'][number];

export function ManifestScreen() {
  const { model, version } = useAnatomyParams();
  const q = useAnatomyBase();
  return (
    <div className="screen">
      <PageHeader title={t('anatomy.title')} />
      <LoadState q={q} area="anatomy" shape="cards">
        {(d) => <ManifestBody d={d} model={model} picked={version} />}
      </LoadState>
    </div>
  );
}

function ManifestBody({ d, model, picked }: { d: AnatomyBase; model: BodyModel; picked: number | null }) {
  const md = d.models[model];
  const ver = shownVersion(md, picked);
  const canCreate = useCan('anatomy', 'create');
  const { name } = useMuscleIndex(d.muscles);
  const mq = useQuery(`anatomy:manifest:${model}:${ver.version}`, (api, signal) => api.anatomy.manifest(model, ver.version, { signal }));
  return (
    <>
      <AnatomyControls tab="manifest" model={model} md={md} shown={ver} picked={picked} />
      {!canCreate && <div className="ana-gap"><NoteBox icon="visibility">{t('anatomy.view_only_note')}</NoteBox></div>}
      <LoadState q={mq} area="anatomy" shape="list">
        {(m) => <ManifestCard m={m} ver={ver} model={model} name={name} canCreate={canCreate} />}
      </LoadState>
    </>
  );
}

function ManifestCard({ m, ver, model, name, canCreate }: { m: ManifestView; ver: ModelVersion; model: BodyModel; name: NameOf; canCreate: boolean }) {
  const columns = useMemo<Column<Row>[]>(() => [
    { id: 'mesh', header: t('anatomy.manifest_col_mesh'), rowHeader: true, sortValue: (r) => r.mesh_name, cell: (r) => <span className="mono">{r.mesh_name}</span> },
    {
      id: 'muscle', header: t('anatomy.mesh_col_muscle'), sortValue: (r) => (r.mapped_to ? name(r.mapped_to) : ''),
      cell: (r) => (r.mapped_to ? name(r.mapped_to) : <span className="muted">{t('anatomy.mesh_new')}</span>),
    },
    {
      id: 'side', header: t('anatomy.col_side'),
      cell: (r) => { const s = r.side ?? sideOfMesh(r.mesh_name); return s ? t(s === 'left' ? 'anatomy.side_left' : 'anatomy.side_right') : <None />; },
    },
    { id: 'layer', header: layerColLabel(), cell: (r) => (r.layer ? layerLabel(r.layer) : <None />) },
  ], [name]);
  const label = t('anatomy.manifest_heading', { label: verLabel(ver) });
  if (!m.rows.length) {
    return <EmptyState icon="view_in_ar" text={t('anatomy.manifest_empty')}
      action={canCreate ? <LinkButton href={anatomyHref('versions', { model, upload: true })} icon="upload">{t('anatomy.manifest_empty_action')}</LinkButton> : undefined} />;
  }
  return (
    <section className="card" aria-labelledby="man-h">
      <div className="card-head">
        <CardTitle id="man-h">{label}</CardTitle>
        <span className="cap">{t('anatomy.manifest_count', { n: m.rows.length })} · {t('anatomy.manifest_of', { model: modelLabel(model), version: ver.version })}</span>
      </div>
      <div className="ana-gap"><NoteBox icon="lock">{t('anatomy.manifest_note')}</NoteBox></div>
      <DataTable rows={m.rows} columns={columns} rowKey={(r) => r.mesh_name} label={label} />
    </section>
  );
}
