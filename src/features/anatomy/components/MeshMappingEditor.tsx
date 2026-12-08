'use client';
/* The mapping form for one version: lost-mesh card (drafts), unmapped muscles, the muscle -> mesh table, the editor
   for the selected muscle, the 3D preview and the Save bar (only while something changed). Mounted per
   model:version (key), so switching version starts a fresh form. */
import { useCallback, useMemo, useState } from 'react';
import { t, tn } from '@/shared/copy';
import type { MuscleSelectedDetail } from '@/shared/anatomy/anatomy3d.js';
import { useAction } from '@/shared/hooks/useAction';
import { useInvalidToast } from '@/shared/hooks/useInvalidToast';
import { getApi } from '@/shared/lib/api';
import { msgText } from '@/shared/lib/api/msg';
import { checkMesh, unusedMeshes, validateMeshMapping, versionDiff } from '@/shared/lib/domain/anatomy';
import { useAnnounce } from '@/shared/store/announce';
import { useUnsavedChanges } from '@/shared/store/navGuard';
import { useToast } from '@/shared/store/toast';
import { Button } from '@/shared/ui/Button';
import { SaveBar } from '@/shared/ui/SaveBar';
import type { ModelState, ModelVersion, Muscle } from '@/shared/types/admin';
import type { BodyModel, Id } from '@/shared/types/data';
import { CardTitle } from '@/shared/ui/Card';
import { initialMap, sameMap, withMesh, withoutMesh, type MeshMap } from '../lib/meshForm';
import { useMuscleIndex } from '../lib/useAnatomy';
import { LostCard } from './LostCard';
import { MeshEditor } from './MeshEditor';
import { MeshPreviewCard } from './MeshPreviewCard';
import { MeshTable } from './MeshTable';

interface Props {
  model: BodyModel;
  md: ModelState;
  ver: ModelVersion;
  versionLabel: string;
  /** This version's manifest (api.anatomy.manifest): the only names the editor offers. */
  manifestNames: string[];
  muscles: Muscle[];
  editable: boolean;
  initialSel: Id | null;
}

export function MeshMappingEditor({ model, md, ver, versionLabel, manifestNames, muscles, editable, initialSel }: Props) {
  const { byId, name } = useMuscleIndex(muscles);
  const ids = useMemo(() => muscles.map((m) => m.id), [muscles]);
  const idSet = useMemo(() => new Set(ids), [ids]);
  const order = useMemo(() => new Map(manifestNames.map((n, i) => [n, i])), [manifestNames]);
  const manifest = useMemo(() => ({ mesh_names: manifestNames }), [manifestNames]);
  const saved = useMemo(() => initialMap(ids, ver.mapping), [ids, ver.mapping]);
  // right after a save, the server's copy stands in until the re-read lands (no flash of the old mapping)
  const [afterSave, setAfterSave] = useState<{ src: MeshMap; map: MeshMap } | null>(null);
  const base = afterSave && afterSave.src === ver.mapping ? afterSave.map : saved;
  const [form, setForm] = useState<MeshMap | null>(null);
  const mapping = form ?? base;
  const dirty = form != null && !sameMap(form, base);
  useUnsavedChanges(dirty);

  const [sel, setSel] = useState<Id | null>(initialSel);
  const [err, setErr] = useState<{ muscleId: Id; text: string } | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  const act = useAction('mesh-save');
  const toast = useToast();
  const say = useAnnounce();
  const invalidToast = useInvalidToast();

  const available = useMemo(() => unusedMeshes(manifest, mapping), [manifest, mapping]);
  const unmapped = useMemo(() => muscles.filter((m) => !(mapping[m.id] ?? []).length), [muscles, mapping]);
  const diff = useMemo(() => (ver.status === 'draft' ? versionDiff(md, ver, mapping) : null), [md, ver, mapping]);
  const newUnmapped = useMemo(() => (diff ? available.filter((n) => diff.added.includes(n)) : []), [diff, available]);
  const previewMeshes = useMemo(() => (sel ? mapping[sel] ?? [] : null), [sel, mapping]);
  const views = sel ? byId.get(sel)?.views : undefined;

  const openEditor = useCallback((id: Id) => { setSel(id); setErr(null); setFocusTick((n) => n + 1); }, []);
  const preview = useCallback((id: Id) => setSel(id), []);
  const onPick = useCallback((d: MuscleSelectedDetail) => {
    if (!d.id || !idSet.has(d.id)) return;
    setSel(d.id);
    requestAnimationFrame(() => document.querySelector(`[data-mesh-row="${d.id}"]`)?.closest('tr')?.scrollIntoView?.({ block: 'nearest' }));
  }, [idSet]);

  const add = (id: Id, n: string) => {
    const e = checkMesh(manifest, mapping, id, n, name);
    if (e) { setErr({ muscleId: id, text: msgText(e) }); setFocusTick((x) => x + 1); invalidToast({ mesh: msgText(e) }); return; }
    setErr(null);
    setForm(withMesh(mapping, id, n, order));
    setFocusTick((x) => x + 1);
    say(t('anatomy.mesh_added', { mesh: n, name: name(id) }));
  };
  const remove = (id: Id, n: string) => { setErr(null); setForm(withoutMesh(mapping, id, n)); setFocusTick((x) => x + 1); };

  const save = async () => {
    const bad = validateMeshMapping(manifest, mapping, idSet, name);
    if (bad) {
      const text = msgText(bad.msg);
      if (bad.muscleId && idSet.has(bad.muscleId)) setSel(bad.muscleId);
      setErr({ muscleId: bad.muscleId ?? sel ?? '', text });
      setFocusTick((x) => x + 1);
      invalidToast({ mesh: text });
      return;
    }
    const src = ver.mapping;
    const r = await act.run((signal) => getApi().anatomy.saveMeshMapping(model, ver.version, mapping, { signal }), { kind: 'save', label: t('common.save') });
    if (r.ok) {
      setAfterSave({ src, map: initialMap(ids, r.data.mapping) });
      setForm(null);
      setErr(null);
      toast.show(t('anatomy.toast_mapping_saved'));
      // the Save bar goes away: focus the edited muscle's Edit meshes
      requestAnimationFrame(() => (sel ? document.querySelector<HTMLElement>(`[data-mesh-edit="${sel}"]`) : null)?.focus());
    } else if (r.error.kind === 'validation') {
      const id = typeof r.error.details?.muscleId === 'string' ? r.error.details.muscleId : sel;
      const text = r.error.fields?.mesh ? msgText(r.error.fields.mesh) : t('anatomy.mesh_must_come_from_manifest');
      if (id && idSet.has(id)) setSel(id);
      setErr({ muscleId: id ?? '', text });
      setFocusTick((x) => x + 1);
      invalidToast({ mesh: text });
    } else if (r.error.kind === 'conflict' && r.error.msg) toast.show(msgText(r.error.msg), 'error', { key: 'act:mesh-save' });
  };

  return (
    <>
      {diff && <LostCard model={model} version={ver.version} liveVersion={md.versions.find((v) => v.status === 'current')?.version ?? 0}
        diff={diff} newUnmapped={newUnmapped} editable={editable} name={name} onEdit={openEditor} />}
      <section className="card ana-gap" data-unmapped aria-labelledby="unm-h">
        <CardTitle id="unm-h">{t('anatomy.unmapped_title')} ({unmapped.length})</CardTitle>
        <p className="muted">{unmapped.length ? tn('anatomy.unmapped_count', unmapped.length) : t('anatomy.unmapped_none')}</p>
        {unmapped.length > 0 && (
          <ul className="chips ana-chips">
            {unmapped.map((m) => <li key={m.id}>{editable ? <button type="button" className="lnk" onClick={() => openEditor(m.id)}>{m.display_name}</button> : m.display_name}</li>)}
          </ul>
        )}
      </section>
      <div className="cols-3">
        <div className="stack">
          <MeshTable muscles={muscles} mapping={mapping} sel={sel} editable={editable} label={t('anatomy.mesh_table_label', { label: versionLabel })}
            onPreview={preview} onEdit={openEditor} />
          {editable && (dirty || act.busy) && (
            <SaveBar status={act.statusSlot}>
              <Button variant="primary" icon="save" onClick={save} {...act.buttonProps}>{t('common.save')}</Button>
            </SaveBar>
          )}
        </div>
        <div className="stack ana-side">
          {editable && sel && byId.has(sel) && (
            <MeshEditor muscleName={name(sel)} versionLabel={versionLabel} names={mapping[sel] ?? []} available={available}
              error={err && err.muscleId === sel ? err.text : undefined} focusTick={focusTick}
              onAdd={(n) => add(sel, n)} onRemove={(n) => remove(sel, n)} />
          )}
          <MeshPreviewCard model={model} versionLabel={versionLabel} meshes={previewMeshes} views={views} onPick={onPick} />
        </div>
      </div>
    </>
  );
}
