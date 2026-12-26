'use client';
/* Bulk actions on the selected rows (API.md §19 "Bulk actions"): "N selected", Publish, Move to draft and Delete
   (Delete asks first, and only for roles that may delete). The server runs each exercise on its own: when every one
   went through a toast says so; when any was blocked a dialog lists them, each with the single action's reason, and
   they stay selected. In the shared BulkBar above the table. */
import { useRef, useState } from 'react';
import { t, tn } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { getApi } from '@/shared/lib/api';
import type { BulkAction, BulkOutcome } from '@/shared/lib/api/types';
import { useToast } from '@/shared/store/toast';
import type { AdminExercise } from '@/shared/types/admin';
import { BulkBar, focusSelection } from '@/shared/ui/BulkBar';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { Dialog } from '@/shared/ui/Dialog';
import { useCan } from '@/features/auth/components/Can';
import { blockedText } from '../lib/blocked';

const DONE_TOAST = { publish: 'exercises.bulk.done_publish', unpublish: 'exercises.bulk.done_unpublish', delete: 'exercises.bulk.done_delete' } as const;

interface Blocked { name: string; reason: string }

export function ExerciseBulkActions({ selected, onSelect }: {
  selected: AdminExercise[];
  /** Sets the selection: the blocked ones after a run, none on Clear selection. */
  onSelect: (ids: string[]) => void;
}) {
  const barRef = useRef<HTMLDivElement>(null);
  const toast = useToast();
  const act = useAction('ex-bulk');
  const canDelete = useCan('exercises', 'delete');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [report, setReport] = useState<{ done: number; blocked: Blocked[] } | null>(null);
  const ids = selected.map((e) => e.id);

  const finish = (action: BulkAction, results: BulkOutcome[]) => {
    const names = new Map(selected.map((e) => [e.id, e.name]));
    const blocked = results.filter((r) => r.result === 'blocked');
    const done = results.length - blocked.length;
    onSelect(blocked.map((r) => r.id));
    if (!blocked.length) {
      toast.show(tn(DONE_TOAST[action], done), 'success', { key: 'ex-bulk' });
      focusSelection(barRef.current);
      return;
    }
    setReport({ done, blocked: blocked.map((r) => ({ name: names.get(r.id) ?? r.id, reason: r.error ? blockedText(r.error) : t('exercises.bulk.blocked_other') })) });
  };

  const run = async (action: 'publish' | 'unpublish', label: string) => {
    const r = await act.run((signal) => getApi().exercises.bulk(action, ids, { signal }), { kind: 'action', label });
    if (r.ok) finish(action, r.data);
  };

  const publishLabel = t('common.publish');
  const unpublishLabel = t('exercises.unpublish');
  return (
    <>
      <BulkBar ref={barRef} label={t('exercises.bulk.label')} countText={tn('exercises.bulk.selected', selected.length)} count={selected.length} onClear={() => onSelect([])}>
        <Button icon="publish" aria-disabled={act.busy} onClick={() => void run('publish', publishLabel)}>{publishLabel}</Button>
        <Button icon="unpublished" aria-disabled={act.busy} onClick={() => void run('unpublish', unpublishLabel)}>{unpublishLabel}</Button>
        {canDelete && <Button variant="danger" icon="delete" aria-disabled={act.busy} onClick={() => setConfirmDelete(true)}>{t('common.delete')}</Button>}
      </BulkBar>
      {act.statusSlot}

      {confirmDelete && (
        <ConfirmDialog open id="ex-bulk-delete" danger title={tn('exercises.bulk.delete_title', selected.length)} body={t('exercises.bulk.delete_body')}
          confirmLabel={t('exercises.bulk.delete_confirm')} onCancel={() => setConfirmDelete(false)}
          run={(signal) => getApi().exercises.bulk('delete', ids, { signal })}
          onDone={(results) => { setConfirmDelete(false); finish('delete', results); }} />
      )}
      {report && (
        <Dialog open alert title={t('exercises.bulk.report_title')} onClose={() => setReport(null)}
          description={tn('exercises.bulk.report_done', report.done)}
          actions={<Button variant="quiet" onClick={() => setReport(null)}>{t('common.close')}</Button>}>
          <p>{tn('exercises.bulk.report_blocked', report.blocked.length)}</p>
          <ul className="stack tight bulk-blocked">
            {report.blocked.map((b) => <li key={b.name}><b>{b.name}</b>: {b.reason}</li>)}
          </ul>
        </Dialog>
      )}
    </>
  );
}
