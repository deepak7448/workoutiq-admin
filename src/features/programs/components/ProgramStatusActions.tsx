'use client';
/* Publish / Move to draft / Delete for a saved program (the exercise screen's pattern, prototype 3b / 8a):
   - Publish: a saved draft whose exercises are all published; then a confirm.
   - Move to draft: published -> draft after a confirm; blocked by unsaved edits (a line) or a live / scheduled
     Home program slot in Featured content (a dialog with a way there).
   - Delete: a danger confirm; the same Featured block. The server archives it (it leaves every list and the app;
     logged workouts keep pointing at it). Back to the list after it.
   Each button is shown only to a role that has the action (programs publish / delete). The API re-checks all of
   it, RBAC included, and writes the audit log. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useCan } from '@/features/auth/components/Can';
import { t } from '@/shared/copy';
import { getApi, type ApiError } from '@/shared/lib/api';
import { msgText } from '@/shared/lib/api/msg';
import { useGuardedNavigate } from '@/shared/store/navGuard';
import { useToast } from '@/shared/store/toast';
import type { AdminProgram } from '@/shared/types/admin';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { Dialog } from '@/shared/ui/Dialog';
import type { ExerciseLite } from '../lib/draft';

type Dlg = null | 'publish' | 'unpublish' | 'delete' | { blocked: 'unpublish' | 'delete'; text: string };

interface Props {
  program: AdminProgram;
  exById: Map<string, ExerciseLite>;
  dirty: boolean;
  setPubErr: (text: string) => void;
}

export function ProgramStatusActions({ program: p, exById, dirty, setPubErr }: Props) {
  const [dlg, setDlg] = useState<Dlg>(null);
  const canPublish = useCan('programs', 'publish');
  const canDelete = useCan('programs', 'delete');
  const toast = useToast();
  const router = useRouter();
  const go = useGuardedNavigate();
  const close = () => setDlg(null);
  if (!canPublish && !canDelete) return null;

  const startPublish = () => {
    if (dirty) return setPubErr(t('common.publish_save_first'));
    const draftEx = p.routines.flatMap((r) => r.exercises).map((e) => exById.get(e.exercise_id)).find((x) => x?.draft);
    if (draftEx) return setPubErr(t('programs.validation.draft_exercise', { name: draftEx.name }));
    setPubErr('');
    setDlg('publish');
  };
  const startUnpublish = () => {
    if (dirty) return setPubErr(t('programs.unpublish_save_first'));
    setPubErr('');
    setDlg('unpublish');
  };
  /* A conflict carrying a featured entry opens the blocked dialog; any other refusal is the line above the form.
     The server's 404 key is generic, so a program that is already gone says so in this screen's words. */
  const onRefused = (which: 'unpublish' | 'delete') => (err: ApiError) => {
    if (err.details?.featured && err.msg) { setDlg({ blocked: which, text: msgText(err.msg) }); return; }
    close();
    if (err.kind === 'not_found') setPubErr(t('programs.not_found'));
    else if (err.msg) setPubErr(msgText(err.msg));
  };

  return (
    <>
      {canPublish && (p.status === 'draft'
        ? <Button icon="publish" onClick={startPublish}>{t('common.publish')}</Button>
        : <Button icon="unpublished" onClick={startUnpublish}>{t('programs.unpublish')}</Button>)}
      {canDelete && <Button variant="danger" icon="delete" onClick={() => setDlg('delete')}>{t('common.delete')}</Button>}

      <ConfirmDialog open={dlg === 'publish'} id="prog-publish" title={t('programs.publish_title', { name: p.name })} body={t('programs.publish_body')}
        confirmLabel={t('programs.publish_confirm')} icon="publish" onCancel={close}
        run={(signal) => getApi().programs.publish(p.id, { signal })}
        onDone={() => { close(); toast.show(t('programs.toast_published'), 'success', { key: 'prog-status' }); }}
        onError={(err) => { close(); if (err.msg) setPubErr(msgText(err.msg)); }} />
      <ConfirmDialog open={dlg === 'unpublish'} id="prog-unpublish" title={t('programs.unpublish_title', { name: p.name })} body={t('programs.unpublish_body')}
        confirmLabel={t('programs.unpublish')} icon="unpublished" onCancel={close}
        run={(signal) => getApi().programs.unpublish(p.id, { signal })}
        onDone={() => { close(); toast.show(t('programs.toast_unpublished'), 'success', { key: 'prog-status' }); }}
        onError={onRefused('unpublish')} />
      <ConfirmDialog open={dlg === 'delete'} id="prog-delete" danger title={t('programs.delete_title', { name: p.name })} body={t('programs.delete_body')}
        confirmLabel={t('programs.delete_confirm')} onCancel={close}
        run={(signal) => getApi().programs.delete(p.id, { signal })}
        onDone={() => { close(); router.replace('/programs'); toast.show(t('programs.toast_deleted'), 'success'); }}
        onError={onRefused('delete')} />
      {typeof dlg === 'object' && dlg !== null && (
        <Dialog open alert onClose={close} description={dlg.text}
          title={t(dlg.blocked === 'delete' ? 'programs.delete_blocked_title' : 'programs.unpublish_blocked_title', { name: p.name })}
          actions={<>
            <Button variant="quiet" onClick={close}>{t('common.close')}</Button>
            <Button icon="star" onClick={() => { close(); go('/featured'); }}>{t('common.go_to', { area: t('nav.featured') })}</Button>
          </>} />
      )}
    </>
  );
}
