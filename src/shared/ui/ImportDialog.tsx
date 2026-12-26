'use client';
/* A CSV import in three steps (API.md §19 "Exercises CSV"; any list with the same preview / apply endpoints can use
   it): pick a file (drop zone, requirements, the columns, the server's template) -> Import sends it, the server
   checks it and saves nothing -> a preview with counts and every row (its problems by column) -> Apply, offered only
   when no row has an error -> counts. A refused file says why in place; when something changed since the preview
   (409 import_outdated) or the preview expired (404) the file has to be sent again. The caller passes the endpoints
   and the area's wording. */
import { useState } from 'react';
import { t, tk, tn } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import type { ApiError } from '@/shared/lib/api';
import { msgText } from '@/shared/lib/api/msg';
import type { ImportCounts, ImportPreview, ImportRow } from '@/shared/lib/api/types';
import { downloadBlob } from '@/shared/lib/files';
import { Button } from './Button';
import { Checklist } from './Checklist';
import { DataTable, type Column } from './DataTable';
import { Dialog } from './Dialog';
import { Disclosure } from './Disclosure';
import { FileDropZone } from './FileDropZone';
import { NoteBox } from './States';
import { Tag, type TagTone } from './Tag';

export interface ImportColumn { name: string; hint: string }

export interface ImportDialogProps {
  title: string;
  lead: string;
  /** What the import does and doesn't change (an info note). */
  info: string;
  requirements: string[];
  /** The columns the header must have, in the server's order. */
  columns: ImportColumn[];
  /** Columns the file may have that the import ignores. */
  readOnlyColumns: string[];
  maxBytes: number;
  maxRows: number;
  /** The done step's sentence. */
  doneBody: string;
  templateName: string;
  template: (signal: AbortSignal) => Promise<Blob>;
  preview: (file: File, signal: AbortSignal) => Promise<ImportPreview>;
  apply: (token: string, signal: AbortSignal) => Promise<ImportCounts>;
  onClose: () => void;
}

const MB = 1024 * 1024;
const COLUMN_RX = /^columns\.(.+)$/;
const POSITION_RX = /^columns\[(\d+)\]$/;

/** A refused file's header or row-count problems, one sentence each. */
function fileProblems(err: ApiError): string {
  if (!err.fields) return err.msg ? msgText(err.msg) : t('errors.upload_failed');
  return Object.entries(err.fields).map(([path, m]) => {
    const missing = COLUMN_RX.exec(path);
    if (missing) return t('import.missing_column', { name: missing[1] });
    const unknown = POSITION_RX.exec(path);
    if (unknown) return t('import.bad_column', { n: Number(unknown[1]) + 1 });
    if (path === 'rows') return m.key === 'errors.too_large' ? t('import.too_many_rows', { max: m.params?.max ?? '' }) : t('import.no_rows');
    return `${path}: ${msgText(m)}`;
  }).join(' ');
}

const ACTION_TAG: Record<ImportRow['action'], { tone: TagTone; icon: 'add' | 'edit' | 'check' | 'error' }> = {
  create: { tone: 'ok', icon: 'add' }, update: { tone: 'neutral', icon: 'edit' }, unchanged: { tone: 'neutral', icon: 'check' }, error: { tone: 'bad', icon: 'error' },
};

const ROW_COLUMNS: Column<ImportRow>[] = [
  { id: 'row', header: t('import.col_row'), num: true, cell: (r) => r.row },
  { id: 'name', header: t('import.col_name'), rowHeader: true, cell: (r) => r.name },
  { id: 'action', header: t('import.col_action'), cell: (r) => <Tag tone={ACTION_TAG[r.action].tone} icon={ACTION_TAG[r.action].icon}>{tk(`import.action_${r.action}`)}</Tag> },
  {
    id: 'problems', header: t('import.col_problems'), wrap: true, cell: (r) => {
      const problems = Object.entries(r.fields);
      if (!problems.length) return <span className="muted">{t('common.none')}</span>;
      return <ul className="stack tight">{problems.map(([col, m]) => <li key={col}><b>{col}</b>: {msgText(m)}</li>)}</ul>;
    },
  },
];

function Counts({ counts }: { counts: ImportCounts }) {
  return (
    <dl className="import-counts">
      {(['create', 'update', 'unchanged', 'error'] as const).map((k) => (
        <div key={k}><dt>{tk(`import.count_${k}`)}</dt><dd>{counts[k]}</dd></div>
      ))}
    </dl>
  );
}

type Step = { at: 'pick'; error?: string } | { at: 'preview'; preview: ImportPreview } | { at: 'done'; counts: ImportCounts };

export function ImportDialog(p: ImportDialogProps) {
  const [step, setStep] = useState<Step>({ at: 'pick' });
  const [file, setFile] = useState<File | null>(null);
  const check = useAction('import-check');
  const apply = useAction('import-apply');
  const fetchTemplate = useAction('import-template');
  const { onClose } = p;

  const choose = (f: File | null) => { setFile(f); setStep({ at: 'pick' }); };

  const start = async () => {
    if (!file) return;
    const r = await check.run((signal) => p.preview(file, signal), { kind: 'upload', busy: t('import.checking') });
    if (r.ok) setStep({ at: 'preview', preview: r.data });
    else if (r.error.kind === 'validation') setStep({ at: 'pick', error: fileProblems(r.error) });
  };

  const onApply = async (token: string) => {
    const r = await apply.run((signal) => p.apply(token, signal), { kind: 'action', label: t('import.apply') });
    if (r.ok) setStep({ at: 'done', counts: r.data });
    else if (r.error.kind === 'conflict' && r.error.msg) setStep({ at: 'pick', error: msgText(r.error.msg) });
    else if (r.error.kind === 'not_found') setStep({ at: 'pick', error: t('import.expired') });
  };

  const downloadTemplate = async () => {
    const r = await fetchTemplate.run((signal) => p.template(signal), { kind: 'action', label: t('import.template'), busy: t('import.template_busy') });
    if (r.ok) downloadBlob(r.data, p.templateName);
  };

  const close = <Button variant="quiet" onClick={onClose}>{t('common.close')}</Button>;

  // a key per step: each step is a new dialog, so focus moves into it (the old step's focused control is gone)
  if (step.at === 'done') return (
    <Dialog key="done" open title={t('import.done_title')} onClose={onClose} description={p.doneBody} actions={close}>
      <Counts counts={step.counts} />
    </Dialog>
  );
  if (step.at === 'preview') {
    const { token, counts, rows } = step.preview;
    return (
      <Dialog key="preview" open wide title={t('import.preview_title')} onClose={onClose} status={apply.statusSlot}
        description={token ? t('import.preview_ready') : t('import.preview_errors')}
        actions={<>
          <Button variant="quiet" icon="upload_file" onClick={() => choose(null)}>{t('import.choose_again')}</Button>
          {token && <Button variant="primary" icon="check" onClick={() => void onApply(token)} {...apply.buttonProps}>{t('import.apply')}</Button>}
        </>}>
        <Counts counts={counts} />
        <DataTable label={t('import.preview_title')} rows={rows} columns={ROW_COLUMNS} rowKey={(r) => String(r.row)} hideCount />
      </Dialog>
    );
  }
  return (
    <Dialog key="pick" open wide icon="upload" title={p.title} description={p.lead} onClose={onClose}
      status={<>{check.statusSlot}{fetchTemplate.statusSlot}</>}
      actions={<>
        <Button variant="ghost" icon="download" className="dlg-aside" onClick={() => void downloadTemplate()} {...fetchTemplate.buttonProps}>{t('import.template')}</Button>
        <Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button>
        <Button variant="primary" icon="upload" onClick={() => void start()} {...check.buttonProps} aria-disabled={!file || check.buttonProps['aria-disabled']}>{t('import.start')}</Button>
      </>}>
      <NoteBox>{p.info}</NoteBox>
      <FileDropZone icon="file_csv" prompt={t('import.drop_prompt')} chooseLabel={t('import.choose')}
        hint={t('import.hint', { max_mb: p.maxBytes / MB, max: p.maxRows.toLocaleString('en-IN') })}
        extensions={['.csv']} maxBytes={p.maxBytes} typeError={t('import.error_type')} sizeError={t('import.error_too_big')}
        file={file} onChange={choose} error={step.error} />
      <section className="stack tight">
        <h3 className="card-title">{t('import.requirements_title')}</h3>
        <Checklist items={p.requirements} />
      </section>
      <Disclosure summary={tn('import.columns_title', p.columns.length)}>
        <dl className="col-list">
          {p.columns.map((c) => <div key={c.name}><dt><code>{c.name}</code></dt><dd>{c.hint}</dd></div>)}
        </dl>
        <p className="help">{t('import.read_only_note', { list: p.readOnlyColumns.join(', ') })}</p>
      </Disclosure>
    </Dialog>
  );
}
