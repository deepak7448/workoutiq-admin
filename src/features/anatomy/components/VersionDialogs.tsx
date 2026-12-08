'use client';
/* The confirm steps on the Versions card: Publish version (or "can't be published yet" when muscles still need a
   decision), Roll back to vN, Delete draft. Each runs through ConfirmDialog (busy / offline / server error toasts);
   success closes it and shows the toast. A server "blocked" reply turns into the blocked dialog. */
import { t, tn } from '@/shared/copy';
import { getApi } from '@/shared/lib/api';
import { msgText } from '@/shared/lib/api/msg';
import { currentVersion, versionDiff, versionOf } from '@/shared/lib/domain/anatomy';
import { useToast } from '@/shared/store/toast';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { Dialog } from '@/shared/ui/Dialog';
import type { ModelState } from '@/shared/types/admin';
import type { BodyModel } from '@/shared/types/data';
import { lostList, modelLabel, type NameOf } from '../lib/view';

export type VersionDialog =
  | { kind: 'publish'; version: number }
  | { kind: 'blocked'; version: number; text: string }
  | { kind: 'rollback'; version: number }
  | { kind: 'delete'; version: number }
  | null;

interface Props {
  dlg: VersionDialog;
  setDlg: (d: VersionDialog) => void;
  model: BodyModel;
  md: ModelState;
  onReview: (version: number) => void;
  /** A version changed status (publish / delete): the upload result for it goes away. */
  onVersionGone: (version: number) => void;
}

/** Publish: blocked first when a muscle that loses a mesh has no decision. */
export function publishDialogFor(md: ModelState, version: number, name: NameOf): VersionDialog {
  const v = versionOf(md, version);
  if (!v || v.status !== 'draft') return null;
  const needs = versionDiff(md, v).needs;
  if (needs.length) return { kind: 'blocked', version, text: tn('anatomy.publish_blocked', needs.length, { version, list: lostList(needs, name) }) };
  return { kind: 'publish', version };
}

export function VersionDialogs({ dlg, setDlg, model, md, onReview, onVersionGone }: Props) {
  const api = getApi();
  const toast = useToast();
  const close = () => setDlg(null);
  const review = (version: number) => { setDlg(null); onReview(version); };
  const cur = currentVersion(md);
  const target = md.history[md.history.length - 1];
  return (
    <>
      <Dialog open={dlg?.kind === 'blocked'} alert title={dlg ? t('anatomy.publish_blocked_title', { version: dlg.version }) : ''} onClose={close}
        description={dlg?.kind === 'blocked' ? dlg.text : undefined}
        actions={<>
          <Button variant="quiet" onClick={close}>{t('common.close')}</Button>
          {dlg && <Button variant="primary" icon="fact_check" onClick={() => review(dlg.version)}>{t('anatomy.review_draft')}</Button>}
        </>} />
      <ConfirmDialog
        open={dlg?.kind === 'publish'} id="ana-publish" icon="publish"
        title={dlg ? t('anatomy.publish_title', { version: dlg.version, model: modelLabel(model) }) : ''}
        body={t('anatomy.publish_body', { previous: cur.version })}
        confirmLabel={t('anatomy.publish_confirm')}
        errorText={{ offline: t('anatomy.publish_error_offline'), server: t('anatomy.publish_error_server') }}
        extra={dlg && <Button icon="fact_check" onClick={() => review(dlg.version)}>{t('anatomy.review_draft')}</Button>}
        onCancel={close}
        run={(signal) => api.anatomy.publish(model, dlg?.version ?? 0, { signal })}
        onDone={() => { if (dlg) onVersionGone(dlg.version); close(); toast.show(t('anatomy.toast_published')); }}
        onError={(e) => { if (dlg && e.kind === 'conflict' && e.msg) setDlg({ kind: 'blocked', version: dlg.version, text: msgText(e.msg) }); }}
      />
      <ConfirmDialog
        open={dlg?.kind === 'rollback' && target != null} id="ana-rollback" icon="undo"
        title={t('anatomy.rollback_title', { model: modelLabel(model), version: target ?? '' })}
        body={t('anatomy.rollback_body', { version: target ?? '', current: cur.version })}
        confirmLabel={t('anatomy.rollback_to', { version: target ?? '' })}
        onCancel={close}
        run={(signal) => api.anatomy.rollback(model, { signal })}
        onDone={() => { onVersionGone(cur.version); close(); toast.show(t('anatomy.toast_rolled_back')); }}
      />
      <ConfirmDialog
        open={dlg?.kind === 'delete'} id="ana-delete" danger
        title={dlg ? t('anatomy.delete_draft_title', { version: dlg.version }) : ''}
        body={t('anatomy.delete_draft_body')}
        confirmLabel={t('anatomy.delete_draft_confirm')}
        onCancel={close}
        run={(signal) => api.anatomy.deleteDraft(model, dlg?.version ?? 0, { signal })}
        onDone={() => { if (dlg) onVersionGone(dlg.version); close(); toast.show(t('anatomy.toast_draft_deleted')); }}
        onError={(e) => { if (e.kind === 'conflict') { close(); toast.show(t('anatomy.delete_current_blocked'), 'info'); } }}
      />
    </>
  );
}
