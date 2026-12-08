'use client';
/* The GLB upload result (prototype glbResult): title + one line, the file, the checks, errors (failed), the diff with
   the live version and a table of each mesh's result; Review draft when muscles still need a decision. */
import { forwardRef } from 'react';
import { t } from '@/shared/copy';
import { fmtSize } from '@/shared/lib/format';
import type { FileFacts } from '@/shared/lib/domain/content';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { Icon } from '@/shared/ui/Icon';
import type { GlbResultView, MeshResultRow } from '../lib/view';

const CHECK_ICON = { ok: 'check_circle', bad: 'cancel', info: 'info', na: 'remove' } as const;
const CHECK_TONE = { ok: 'ok', bad: 'bad', info: 'na', na: 'na' } as const;
const COLUMNS: Column<MeshResultRow>[] = [
  { id: 'name', header: t('anatomy.mesh_col_name'), rowHeader: true, cell: (r) => <span className="mono">{r.name}</span> },
  { id: 'result', header: t('anatomy.mesh_col_result'), cell: (r) => <span className="row-x"><Icon name={r.icon} className={r.tone} /><span>{r.text}</span></span> },
];

interface Props { view: GlbResultView; file: FileFacts; version?: number; onReview: (version: number) => void }

export const GlbResult = forwardRef<HTMLElement, Props>(function GlbResult({ view, file, version, onReview }, ref) {
  const failed = view.kind === 'failed';
  return (
    <section ref={ref} tabIndex={-1} id="glb-result" data-glb-result={view.kind} className={`ana-result ${failed ? 'st-act' : 'note-box'}`} aria-labelledby="glb-result-h">
      <h3 className="h3 row-x" id="glb-result-h">
        <Icon name={view.kind === 'valid' ? 'check_circle' : view.kind === 'review' ? 'info' : 'error'} className={view.kind === 'valid' ? 'ok' : failed ? 'bad' : 'na'} />
        <span>{view.title}</span>
      </h3>
      <p>{view.body}</p>
      <p className="cap mono">{file.name} · {fmtSize(file.size_mb)}</p>
      <h4 className="cap">{t('anatomy.check_list_title')}</h4>
      <ul className="checks-list">
        {view.checks.map((c) => (
          <li key={c.label} data-check={c.state}><Icon name={CHECK_ICON[c.state]} className={CHECK_TONE[c.state]} /><span>{c.label}: {c.text}</span></li>
        ))}
      </ul>
      {view.errors.map((e) => <p key={e} className="ana-err"><Icon name="error" size="sm" /><span>{e}</span></p>)}
      {view.infos.map((i) => <p key={i.text} className="ana-warn"><Icon name={i.icon} size="sm" /><span>{i.text}</span></p>)}
      {view.meshRows.length > 0 && <DataTable rows={view.meshRows} columns={COLUMNS} rowKey={(r) => r.name} label={t('anatomy.check_list_title')} />}
      {view.review && version != null && <div><Button icon="fact_check" onClick={() => onReview(version)}>{t('anatomy.review_draft')}</Button></div>}
    </section>
  );
});
