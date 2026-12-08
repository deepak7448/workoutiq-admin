'use client';
/* Viewing a draft: the muscles that would lose a mesh compared with the live version, and what was decided for each
   (Needs a decision · Mapped again · No mesh in this model / Accepted: {mesh} missing), plus the new meshes waiting
   to be mapped. Deciding: Edit meshes (map it again) or accept the loss, a confirmed server action. */
import { useState } from 'react';
import { t, tn } from '@/shared/copy';
import { getApi } from '@/shared/lib/api';
import type { LostMuscle, VersionDiff } from '@/shared/lib/domain/anatomy';
import { useToast } from '@/shared/store/toast';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { Tag } from '@/shared/ui/Tag';
import type { BodyModel, Id } from '@/shared/types/data';
import { CardTitle } from '@/shared/ui/Card';
import { lostList, partialBody, type NameOf } from '../lib/view';
import { None } from './None';

interface Props {
  model: BodyModel;
  version: number;
  liveVersion: number;
  diff: VersionDiff;
  /** New meshes in this draft no muscle uses yet. */
  newUnmapped: string[];
  editable: boolean;
  name: NameOf;
  onEdit: (id: Id) => void;
}

function DecisionTag({ l }: { l: LostMuscle }) {
  if (l.state === 'needs') return <Tag icon="error" tone="bad">{t('anatomy.lost_needs')}</Tag>;
  if (l.state === 'remapped') return <Tag icon="check_circle" tone="ok">{t('anatomy.lost_remapped')}</Tag>;
  return l.partial ? <Tag icon="task_alt">{t('anatomy.lost_accepted', { mesh: l.names.join(', ') })}</Tag> : <Tag icon="block">{t('anatomy.lost_no_mesh')}</Tag>;
}

export function LostCard({ model, version, liveVersion, diff, newUnmapped, editable, name, onEdit }: Props) {
  const toast = useToast();
  const [accept, setAccept] = useState<LostMuscle | null>(null);
  const columns: Column<LostMuscle>[] = [
    { id: 'muscle', header: t('anatomy.mesh_col_muscle'), rowHeader: true, cell: (l) => name(l.id) },
    { id: 'meshes', header: t('anatomy.lost_col_meshes'), cell: (l) => <span className="mono">{l.names.join(', ')}</span> },
    { id: 'decision', header: t('anatomy.lost_col_decision'), cell: (l) => <DecisionTag l={l} /> },
    {
      id: 'actions', header: t('common.col_actions'),
      cell: (l) => (editable ? (
        <div className="row-x nw">
          <Button size="sm" icon="edit" data-lost-edit={l.id} aria-label={t('anatomy.edit_mapping_for', { name: name(l.id) })} onClick={() => onEdit(l.id)}>{t('anatomy.edit_mapping')}</Button>
          {l.state === 'needs' && (l.partial
            ? <Button size="sm" icon="task_alt" aria-label={t('anatomy.lost_publish_without_for', { mesh: l.names.join(', '), name: name(l.id) })} onClick={() => setAccept(l)}>{t('anatomy.lost_publish_without', { mesh: l.names.join(', ') })}</Button>
            : <Button size="sm" icon="block" aria-label={t('anatomy.lost_no_mesh_for', { name: name(l.id) })} onClick={() => setAccept(l)}>{t('anatomy.lost_no_mesh')}</Button>)}
        </div>
      ) : <None />),
    },
  ];
  const summary = diff.lost.length
    ? (diff.needs.length ? tn('anatomy.publish_blocked', diff.needs.length, { version, list: lostList(diff.needs, name) }) : t('anatomy.lost_all_decided'))
    : t('anatomy.lost_none', { version: liveVersion });
  const mesh = accept?.names.join(', ') ?? '';
  const action = accept?.partial ? t('anatomy.lost_publish_without', { mesh }) : t('anatomy.lost_no_mesh');

  return (
    <section className="card ana-gap" data-lost-card aria-labelledby="lost-h">
      <CardTitle id="lost-h" tabIndex={-1}>{t('anatomy.lost_title')} ({diff.lost.length})</CardTitle>
      <p className="muted ana-gap">{summary}</p>
      {diff.lost.length > 0 && <DataTable rows={diff.lost} columns={columns} rowKey={(l) => l.id} label={t('anatomy.lost_title')} />}
      {newUnmapped.length > 0 && <>
        <h3 className="h3 ana-top">{t('anatomy.new_unmapped_title')} ({newUnmapped.length})</h3>
        <p className="help">{t('anatomy.new_unmapped_help')}</p>
        <ul className="chips ana-chips">{newUnmapped.map((n) => <li key={n} className="pchip ro mono">{n}</li>)}</ul>
      </>}
      <ConfirmDialog
        open={accept != null} id="ana-lost" icon={accept?.partial ? 'task_alt' : 'block'}
        title={accept ? (accept.partial ? t('anatomy.lost_partial_title', { version, mesh }) : t('anatomy.lost_no_mesh_title', { name: name(accept.id) })) : ''}
        body={accept ? (accept.partial ? partialBody(accept, version, name) : t('anatomy.lost_no_mesh_body', { name: name(accept.id), list: mesh, version })) : ''}
        confirmLabel={action}
        onCancel={() => setAccept(null)}
        run={(signal) => getApi().anatomy.acceptLoss(model, version, accept?.id ?? '', { signal })}
        onDone={() => {
          const l = accept;
          setAccept(null);
          if (!l) return;
          if (l.partial) toast.show(t('anatomy.toast_lost_partial', { name: name(l.id), mesh: l.names.join(', '), version }), 'warning');
          else toast.show(t('anatomy.toast_lost_marked', { name: name(l.id) }));
          // afterwards: that row's Edit meshes (the button that opened the dialog is gone)
          requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-lost-edit="${l.id}"]`)?.focus()));
        }}
      />
    </section>
  );
}
