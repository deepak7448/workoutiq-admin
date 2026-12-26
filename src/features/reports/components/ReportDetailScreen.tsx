'use client';
/* 11a Report: the report's facts (with a link to the reported item when your role can open it), a staff-only note
   (Save) and the one next status step (Start review / Mark resolved / Reopen). Resolving needs a note. Roles
   without reports.edit see the note read-only. Leaving with an unsaved note asks first. */
import { useState, type FormEvent } from 'react';
import { t } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { useInvalidToast } from '@/shared/hooks/useInvalidToast';
import { PageHeader } from '@/shared/layout/PageHeader';
import { getApi } from '@/shared/lib/api';
import { fieldTexts } from '@/shared/lib/api/msg';
import { useQuery } from '@/shared/lib/api/query';
import type { ReportView } from '@/shared/lib/api/types';
import { fmtWhen, human } from '@/shared/lib/format';
import { can } from '@/shared/lib/rbac';
import { AppLink, useUnsavedChanges } from '@/shared/store/navGuard';
import { useToast } from '@/shared/store/toast';
import type { StaffRole } from '@/shared/types/data';
import { Button } from '@/shared/ui/Button';
import { ReadOnlyField, TextAreaField } from '@/shared/ui/Field';
import { KeyValueTable, type KeyValueRow } from '@/shared/ui/KeyValueTable';
import { NoValue } from '@/shared/ui/NoValue';
import { LoadState, NoteBox } from '@/shared/ui/States';
import { useSession } from '@/features/auth/lib/session';
import { NEXT, itemArea, typeLabel } from '../lib/reports';
import { ReportStatusTag } from './ReportStatusTag';

const NOTE_ID = 'f-note';
/** The server's limit (ReportNoteText). */
const NOTE_MAX = 1000;

function facts(r: ReportView, role: StaffRole): KeyValueRow[] {
  const area = r.about ? itemArea(r.about.type) : null;
  const about = !r.about ? <NoValue />
    : area && can(role, area, 'view')
      ? <AppLink className="lnk" href={`/${area}/${encodeURIComponent(r.about.id)}`}>{t('reports.open_item', { name: r.about.name })}</AppLink>
      : r.about.name;
  return [
    { id: 'created', label: t('reports.col_created'), value: <span className="mono">{fmtWhen(r.created)}</span> },
    { id: 'type', label: t('reports.col_type'), value: typeLabel(r.type) },
    { id: 'reporter', label: t('reports.detail_reporter'), value: r.reporter_name ?? t('reports.reporter_unknown') },
    ...(r.platform ? [{ id: 'platform', label: t('reports.detail_platform'), value: human(r.platform) }] : []),
    ...(r.app_version ? [{ id: 'app_version', label: t('reports.detail_app_version'), value: r.app_version }] : []),
    { id: 'about', label: t('reports.col_about'), value: about },
    { id: 'assigned', label: t('reports.col_assigned'), value: r.assignee_name ?? t('reports.unassigned') },
    { id: 'description', label: t('reports.col_description'), value: r.description },
  ];
}

function ReportBody({ r, role }: { r: ReportView; role: StaffRole }) {
  const edit = can(role, 'reports', 'edit');
  const [draft, setDraft] = useState<string | null>(null);
  /** What the server said about the note (gone when it is edited). */
  const [err, setErr] = useState('');
  /** Resolving needs a note (the server's rule). Checked once Resolve is tried, then live, so it goes as you type. */
  const [resolveTried, setResolveTried] = useState(false);
  const saveAct = useAction('rep-note');
  const statusAct = useAction('rep-act');
  const toast = useToast();
  const invalidToast = useInvalidToast();
  const saved = r.note ?? '';
  const note = draft ?? saved;
  useUnsavedChanges(edit && draft !== null && draft !== saved);
  const next = NEXT[r.status];
  const noteMissing = next.to === 'resolved' && !note.trim();
  const noteError = (resolveTried && noteMissing ? t('reports.resolve_note_required') : '') || err;

  const fail = (fields: Record<string, string>) => { setErr(fields.note ?? ''); invalidToast(fields, NOTE_ID); };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    const res = await saveAct.run((signal) => getApi().reports.saveNote(r.id, note, { signal }), { kind: 'action', label: t('common.save') });
    if (res.ok) { setDraft(null); toast.show(t('reports.toast_note_saved'), 'success'); }
    else if (res.error.kind === 'validation') fail(fieldTexts(res.error.fields));
  };

  const step = async () => {
    setErr('');
    if (next.to === 'resolved') setResolveTried(true);
    if (noteMissing) { invalidToast({ note: t('reports.resolve_note_required') }, NOTE_ID); return; }
    const res = await statusAct.run((signal) => getApi().reports.setStatus(r.id, next.to, note, { signal }), { kind: 'action', label: t(next.label) });
    if (res.ok) { setDraft(null); toast.show(t(next.toast), 'success'); }
    else if (res.error.kind === 'validation') fail(fieldTexts(res.error.fields));
  };

  return (
    <div className="cols-3">
      <section className="card" aria-label={t('reports.detail_title')}>
        <KeyValueTable rows={facts(r, role)} />
      </section>
      <div className="card">
        {edit ? (
          <form className="stack" noValidate onSubmit={save}>
            <TextAreaField id={NOTE_ID} label={t('reports.note_label')} placeholder={t('reports.placeholders.note')} help={t('reports.note_helper')} rows={4}
              value={note} maxLength={NOTE_MAX} onChange={(e) => { setDraft(e.target.value); setErr(''); }} error={noteError || undefined} />
            {statusAct.statusSlot}
            <div className="row-x">
              <Button type="submit" icon="save" {...saveAct.buttonProps}>{t('common.save')}</Button>
              <Button variant={next.to === 'open' ? 'secondary' : 'primary'} icon={next.icon} onClick={step} {...statusAct.buttonProps}>{t(next.label)}</Button>
            </div>
            {saveAct.statusSlot}
          </form>
        ) : (
          <div className="stack">
            <ReadOnlyField label={t('reports.note_label')}>{saved}</ReadOnlyField>
            <NoteBox icon="visibility">{t('common.read_only_note')}</NoteBox>
          </div>
        )}
      </div>
    </div>
  );
}

export function ReportDetailScreen({ id }: { id: string }) {
  const q = useQuery(`report:${id}`, (api, signal) => api.reports.get(id, { signal }));
  const me = useSession();
  const r = q.data;
  if (!me) return null;
  return (
    <div className="screen">
      <PageHeader
        title={r ? `${t('reports.detail_title')}: ${typeLabel(r.type)}` : t('reports.detail_title')}
        crumbs={[{ label: t('reports.title'), href: '/reports' }, { label: t('reports.detail_title') }]}
        tags={r && <ReportStatusTag status={r.status} />}
      />
      <LoadState q={q} area="reports" shape="cards" back="/reports">{(rep) => <ReportBody key={rep.id} r={rep} role={me.role} />}</LoadState>
    </div>
  );
}
