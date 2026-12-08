'use client';
/* Anatomy models > Mesh-ID mapping (prototype 6b, spec §21 "map anatomical mesh identifiers"). Each muscle maps to
   one or more mesh names from the shown version's manifest (api.anatomy.manifest), each used once. Editable: a
   draft, or the live version while no draft exists, for roles with anatomy edit. Saved with validateMeshMapping
   first; the API checks the same rules again. */
import { useCallback, useMemo, useState } from 'react';
import { t } from '@/shared/copy';
import { useCan } from '@/features/auth/components/Can';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useQuery } from '@/shared/lib/api/query';
import { draftVersions, meshEditable } from '@/shared/lib/domain/anatomy';
import { useGuardedNavigate } from '@/shared/store/navGuard';
import { Button } from '@/shared/ui/Button';
import { Icon } from '@/shared/ui/Icon';
import { LoadState, NoteBox } from '@/shared/ui/States';
import type { BodyModel } from '@/shared/types/data';
import { anatomyHref } from '../lib/params';
import { shownVersion, useAnatomyBase, useAnatomyParams, type AnatomyBase } from '../lib/useAnatomy';
import { modelLabel, verLabel } from '../lib/view';
import { AnatomyControls } from './AnatomyControls';
import { MeshMappingEditor } from './MeshMappingEditor';

export function MeshMappingScreen() {
  const { model, version, muscle } = useAnatomyParams();
  const q = useAnatomyBase();
  return (
    <div className="screen">
      <PageHeader title={t('anatomy.title')} />
      <LoadState q={q} area="anatomy" shape="cards">
        {(d) => <MeshBody d={d} model={model} picked={version} muscle={muscle} />}
      </LoadState>
    </div>
  );
}

function MeshBody({ d, model, picked, muscle }: { d: AnatomyBase; model: BodyModel; picked: number | null; muscle: string | null }) {
  const md = d.models[model];
  const ver = shownVersion(md, picked);
  const canEdit = useCan('anatomy', 'edit');
  const canCreate = useCan('anatomy', 'create');
  const go = useGuardedNavigate();
  const draft = draftVersions(md)[0];
  const editable = canEdit && meshEditable(md, ver);
  const mq = useQuery(`anatomy:manifest:${model}:${ver.version}`, (api, signal) => api.anatomy.manifest(model, ver.version, { signal }));
  const viewDraft = useCallback(() => { if (draft) go(anatomyHref('mesh', { model, version: draft.version })); }, [draft, go, model]);
  const manifestNames = useMemo(() => mq.data?.rows.map((r) => r.mesh_name), [mq.data]);
  const [initialSel] = useState(() => (muscle && d.muscles.some((m) => m.id === muscle) ? muscle : null));

  return (
    <>
      <AnatomyControls tab="mesh" model={model} md={md} shown={ver} picked={picked} />
      {!canCreate && <div className="ana-gap"><NoteBox icon="visibility">{t('anatomy.view_only_note')}</NoteBox></div>}
      <p className="lead ana-gap">{t('anatomy.mesh_mapping_note')} {t('anatomy.manifest_of', { model: modelLabel(model), version: ver.version })}</p>
      {ver.status === 'current' && draft && canEdit && (
        <div className="note-box ana-gap" data-live-locked>
          <Icon name="lock" />
          <div className="stack tight">
            <span>{t('anatomy.live_locked_note', { version: ver.version })}</span>
            <div><Button size="sm" icon="visibility" onClick={viewDraft}>{t('anatomy.view_draft', { version: draft.version })}</Button></div>
          </div>
        </div>
      )}
      {(ver.status === 'previous' || ver.status === 'rolled_back') && (
        <div className="ana-gap"><NoteBox icon="lock">{t('anatomy.old_version_note', { version: ver.version })}</NoteBox></div>
      )}
      <LoadState q={mq} area="anatomy" shape="list">
        {() => manifestNames && (
          <MeshMappingEditor key={`${model}:${ver.version}`} model={model} md={md} ver={ver} versionLabel={verLabel(ver)}
            manifestNames={manifestNames} muscles={d.muscles} editable={editable} initialSel={initialSel} />
        )}
      </LoadState>
    </>
  );
}
