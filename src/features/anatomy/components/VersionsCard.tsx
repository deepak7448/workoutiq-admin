'use client';
/* "3D body model" card: every version (live / draft / previous / rolled back) with who and when, size and mesh count,
   and the actions each role may take: Publish version · Review draft · Delete draft on drafts, Roll back to vN on the
   live row. One accent action: Publish on the latest draft when it can publish, else Review draft. */
import { useMemo } from 'react';
import { t, tn } from '@/shared/copy';
import { useCan } from '@/features/auth/components/Can';
import { draftVersions, versionDiff } from '@/shared/lib/domain/anatomy';
import { fmtDate, fmtSize } from '@/shared/lib/format';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { NoteBox } from '@/shared/ui/States';
import { Tag } from '@/shared/ui/Tag';
import type { ModelState, ModelVersion } from '@/shared/types/admin';
import type { Id } from '@/shared/types/data';
import { CardTitle } from '@/shared/ui/Card';
import { STATUS_TAG } from '../lib/view';
import { None } from './None';

interface Props {
  md: ModelState;
  people: Record<Id, { name: string }>;
  onPublish: (version: number) => void;
  onReview: (version: number) => void;
  onDelete: (version: number) => void;
  onRollback: () => void;
}

interface Row { v: ModelVersion; needs: number }

export function VersionsCard({ md, people, onPublish, onReview, onDelete, onRollback }: Props) {
  const canPublish = useCan('anatomy', 'publish');
  const canDelete = useCan('anatomy', 'delete');
  const latest = useMemo(() => draftVersions(md)[0]?.version ?? null, [md]);
  // the diff runs once per draft, not per render of a cell
  const rows = useMemo<Row[]>(
    () => md.versions.slice().sort((a, b) => b.version - a.version).map((v) => ({ v, needs: v.status === 'draft' ? versionDiff(md, v).needs.length : 0 })),
    [md],
  );
  const target = md.history[md.history.length - 1];

  const columns = useMemo<Column<Row>[]>(() => [
    {
      id: 'version', header: t('anatomy.col_version'), rowHeader: true,
      cell: ({ v }) => <span className="row-x">{t('anatomy.version_label', { version: v.version })}{v.placeholder && <Tag icon="construction">{t('anatomy.placeholder_tag')}</Tag>}</span>,
    },
    {
      id: 'status', header: t('anatomy.col_status'),
      cell: ({ v, needs }) => {
        const s = STATUS_TAG[v.status];
        return <>
          <Tag icon={s.icon} tone={s.ok ? 'ok' : 'neutral'}>{t(s.key)}</Tag>
          {needs > 0 && <div className="cap">{tn('anatomy.lost_needs_count', needs)}</div>}
        </>;
      },
    },
    { id: 'uploaded', header: t('anatomy.col_uploaded'), nowrap: true, cell: ({ v }) => fmtDate(v.uploaded) },
    { id: 'by', header: t('anatomy.col_by'), cell: ({ v }) => (v.by ? people[v.by]?.name ?? v.by : t('anatomy.by_generator')) },
    { id: 'size', header: t('anatomy.col_size'), num: true, nowrap: true, cell: ({ v }) => (v.size_mb != null ? fmtSize(v.size_mb) : <None />) },
    { id: 'meshes', header: t('anatomy.col_meshes'), num: true, cell: ({ v }) => v.mesh_names.length },
    {
      id: 'actions', header: t('common.col_actions'),
      cell: ({ v, needs }) => {
        const acts = [];
        if (v.status === 'draft') {
          const isLatest = v.version === latest;
          const limePub = canPublish && isLatest && needs === 0;
          const limeRev = canPublish && isLatest && !limePub;
          if (canPublish) acts.push(<Button key="p" size="sm" icon="publish" variant={limePub ? 'primary' : 'secondary'} onClick={() => onPublish(v.version)}>{t('anatomy.publish')}</Button>);
          acts.push(<Button key="r" size="sm" icon="fact_check" variant={limeRev ? 'primary' : 'secondary'} onClick={() => onReview(v.version)}>{t('anatomy.review_draft')}</Button>);
          if (canDelete) acts.push(<Button key="d" size="sm" icon="delete" variant="danger" onClick={() => onDelete(v.version)}>{t('anatomy.delete_draft')}</Button>);
        }
        if (v.status === 'current' && target != null && canPublish) {
          acts.push(<Button key="b" size="sm" icon="undo" onClick={onRollback}>{t('anatomy.rollback_to', { version: target })}</Button>);
        }
        return acts.length ? <div className="row-x nw">{acts}</div> : <None />;
      },
    },
  ], [people, latest, canPublish, canDelete, target, onPublish, onReview, onDelete, onRollback]);

  return (
    <section className="card" aria-labelledby="ana-ver-h">
      <div className="card-head">
        <CardTitle id="ana-ver-h">{t('anatomy.card_title')}</CardTitle>
        <span className="cap">{tn('anatomy.versions_count', md.versions.length)}</span>
      </div>
      <div className="ana-gap">
        <NoteBox icon="construction">{t('anatomy.placeholder_note')}</NoteBox>
        {/* BodyParts3D's licence (CC BY 4.0) asks for this credit line word for word. */}
        <p className="cap ana-after">{t('anatomy.credit')}</p>
      </div>
      <DataTable rows={rows} columns={columns} rowKey={(r) => String(r.v.version)} label={t('anatomy.versions_title')} hideCount />
      {target == null && canPublish && <p className="help ana-after">{t('anatomy.rollback_none')}</p>}
    </section>
  );
}
