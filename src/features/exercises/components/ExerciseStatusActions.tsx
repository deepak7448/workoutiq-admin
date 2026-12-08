'use client';
/* Publish / Move to draft / Delete on the exercise edit screen (prototype 3b), with the same checks and dialogs:
   - Publish: needs a saved form, the full field check and a primary muscle; then a confirm.
   - Move to draft: blocked by unsaved edits, a live/scheduled Featured slot (dialog) or published programs (line);
     after it, a success toast with Undo (publishes it again).
   - Delete: blocked by Featured (dialog) or any program / custom routine (dialog listing them, Move to draft offered
     when that is allowed); else a danger confirm. The API re-checks all of it. */
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { t, tn } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { getApi, type ApiError } from '@/shared/lib/api';
import { fieldTexts, msgText } from '@/shared/lib/api/msg';
import { useGuardedNavigate, AppLink } from '@/shared/store/navGuard';
import { useToast } from '@/shared/store/toast';
import type { AdminExercise } from '@/shared/types/admin';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { Dialog } from '@/shared/ui/Dialog';
import { useCan } from '@/features/auth/components/Can';
import type { ExerciseDetail } from '../lib/load';

export interface PubErr { text: string; mapLink?: boolean }
type Dlg = null | 'publish' | 'unpublish' | 'delete' | 'usage' | { featured: 'unpublish' | 'delete' };

interface Props {
  exercise: AdminExercise;
  detail: ExerciseDetail;
  dirty: boolean;
  /** Full check of what is saved: field errors (display text), empty when complete. */
  checkSaved: () => Record<string, string>;
  showErrors: (errors: Record<string, string>) => void;
  setPubErr: (e: PubErr | null) => void;
}

export function ExerciseStatusActions({ exercise: e, detail, dirty, checkSaved, showErrors, setPubErr }: Props) {
  const [dlg, setDlg] = useState<Dlg>(null);
  const toast = useToast();
  const router = useRouter();
  const go = useGuardedNavigate();
  const undoAct = useAction('ex-undo');
  const canPublish = useCan('exercises', 'publish');
  const canDelete = useCan('exercises', 'delete');
  const usage = detail.usage;
  const statusKey = `ex-status:${e.id}`;
  const close = () => setDlg(null);

  // leaving the screen takes the Undo off the toast (the message stays)
  useEffect(() => () => toast.dropAction(statusKey), [toast, statusKey]);

  const pubPrograms = usage?.programs.filter((p) => p.status === 'published') ?? [];
  const unpublishAllowed = e.status === 'published' && !pubPrograms.length && !usage?.featured;

  const conflictLine = (err: ApiError) => { if (err.msg) setPubErr({ text: msgText(err.msg), mapLink: err.msg.key === 'exercises.validation.publish_needs_mapping' }); };

  const startPublish = () => {
    if (dirty) return setPubErr({ text: t('common.publish_save_first') });
    const er = checkSaved();
    if (Object.keys(er).length) { setPubErr({ text: t('exercises.publish_incomplete') }); showErrors(er); return; }
    if (!detail.primaryNames.length) return setPubErr({ text: t('exercises.validation.publish_needs_mapping'), mapLink: true });
    setPubErr(null);
    setDlg('publish');
  };
  const startUnpublish = () => {
    if (dirty) return setPubErr({ text: t('exercises.unpublish_save_first') });
    if (usage?.featured) return setDlg({ featured: 'unpublish' });
    if (pubPrograms.length) return setPubErr({ text: tn('exercises.unpublish_blocked_programs', pubPrograms.length, { list: pubPrograms.map((p) => p.name).join(', ') }) });
    setPubErr(null);
    setDlg('unpublish');
  };
  const startDelete = () => {
    if (usage?.featured) return setDlg({ featured: 'delete' });
    setDlg(usage?.any ? 'usage' : 'delete');
  };

  const undo = () => {
    void undoAct.run((signal) => getApi().exercises.publish(e.id, { signal }), { kind: 'action', label: t('toast.undo') })
      .then((r) => { if (r.ok) toast.show(t('exercises.toast_published'), 'success', { key: statusKey }); });
  };

  const buttons = (
    <>
      {canPublish && (e.status === 'draft'
        ? <Button icon="publish" onClick={startPublish}>{t('common.publish')}</Button>
        : <Button icon="unpublished" onClick={startUnpublish}>{t('exercises.unpublish')}</Button>)}
      {canDelete && <Button variant="danger" icon="delete" onClick={startDelete}>{t('common.delete')}</Button>}
    </>
  );

  const fe = usage?.featured;
  const dialogs = (
    <>
      <ConfirmDialog open={dlg === 'publish'} id="ex-publish" title={t('exercises.publish_title', { name: e.name })} body={t('exercises.publish_body')}
        confirmLabel={t('exercises.publish_confirm')} icon="publish" onCancel={close}
        run={(signal) => getApi().exercises.publish(e.id, { signal })}
        onDone={() => { close(); toast.show(t('exercises.toast_published'), 'success', { key: statusKey }); }}
        onError={(err) => {
          close();
          if (err.kind === 'validation') { setPubErr({ text: t('exercises.publish_incomplete') }); showErrors(fieldTexts(err.fields)); } else conflictLine(err);
        }} />
      <ConfirmDialog open={dlg === 'unpublish'} id="ex-unpublish" title={t('exercises.unpublish_title', { name: e.name })} body={t('exercises.unpublish_body')}
        confirmLabel={t('exercises.unpublish')} icon="unpublished" onCancel={close}
        run={(signal) => getApi().exercises.unpublish(e.id, { signal })}
        onDone={() => { close(); toast.show(t('exercises.toast_unpublished'), 'success', { key: statusKey, action: { label: t('toast.undo'), fn: undo } }); }}
        onError={(err) => { close(); conflictLine(err); }} />
      <ConfirmDialog open={dlg === 'delete'} id="ex-delete" danger title={t('exercises.delete_title', { name: e.name })} body={t('exercises.delete_body')}
        confirmLabel={t('exercises.delete_confirm')} onCancel={close}
        run={(signal) => getApi().exercises.delete(e.id, { signal })}
        onDone={() => { close(); router.replace('/exercises'); toast.show(t('exercises.toast_deleted'), 'success'); }}
        onError={(err) => { close(); conflictLine(err); }} />
      {fe && typeof dlg === 'object' && dlg !== null && (
        <Dialog open alert onClose={close}
          title={dlg.featured === 'delete' ? t('exercises.delete_blocked_title', { name: e.name }) : t('exercises.unpublish_blocked_title', { name: e.name })}
          description={msgText({ key: 'exercises.featured_blocked', params: { name: e.name, slot: fe.slot, start: fe.start, end: fe.end } })}
          actions={<>
            <Button variant="quiet" onClick={close}>{t('common.close')}</Button>
            <Button icon="star" onClick={() => { close(); go('/featured'); }}>{t('common.go_to', { area: t('nav.featured') })}</Button>
          </>} />
      )}
      {usage && (
        <Dialog open={dlg === 'usage'} alert onClose={close} title={t('exercises.delete_blocked_title', { name: e.name })}
          actions={<>
            <Button variant="quiet" onClick={close}>{t('common.close')}</Button>
            {canPublish && unpublishAllowed && <Button icon="unpublished" onClick={() => { close(); startUnpublish(); }}>{t('exercises.unpublish')}</Button>}
          </>}>
          {usage.programs.length > 0 && <>
            <p>{tn('exercises.delete_blocked_programs', usage.programs.length)}</p>
            <ul className="stack tight">
              {usage.programs.map((p) => <li key={p.id}><AppLink className="lnk" href={`/programs/${p.id}`} onClick={close}>{t('exercises.usage_program', { name: p.name, list: p.routines.join(', ') })}</AppLink></li>)}
            </ul>
          </>}
          {usage.custom.length > 0 && <>
            <p>{tn(canPublish && unpublishAllowed ? 'exercises.delete_blocked_custom' : 'exercises.delete_blocked_custom_no_alt', usage.custom.length)}</p>
            <ul className="stack tight">{usage.custom.map((c, i) => <li key={`${c}-${i}`}>{t('exercises.custom_routine_label', { name: c })}</li>)}</ul>
          </>}
        </Dialog>
      )}
    </>
  );

  return <>{buttons}{dialogs}</>;
}
