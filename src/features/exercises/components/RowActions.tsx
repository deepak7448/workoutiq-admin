'use client';
/* A row's actions on the Exercises list: the pencil (edit) and the ⋯ menu with only what the role may do: Publish or
   Move to draft, Exercise media, Muscle mapping, Delete. Publish and Move to draft run at once (the edit screen's
   Undo isn't offered here); Delete asks first. A refused action says why in the single action's words (a toast). */
import { useState } from 'react';
import { t } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { getApi } from '@/shared/lib/api';
import { useGuardedNavigate } from '@/shared/store/navGuard';
import { useToast } from '@/shared/store/toast';
import type { AdminExercise } from '@/shared/types/admin';
import { IconButton } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { MenuButton, type MenuItem } from '@/shared/ui/MenuButton';
import { useCan } from '@/features/auth/components/Can';
import { blockedText } from '../lib/blocked';

/** One action runner and one delete dialog for the whole list; each row's buttons call it. */
export function useRowActions() {
  const toast = useToast();
  const go = useGuardedNavigate();
  const act = useAction('ex-row');
  const [deleting, setDeleting] = useState<AdminExercise | null>(null);
  const can = {
    edit: useCan('exercises', 'edit'),
    publish: useCan('exercises', 'publish'),
    delete: useCan('exercises', 'delete'),
    media: useCan('media', 'view'),
    mapping: useCan('mapping', 'view'),
  };

  const setStatus = async (e: AdminExercise) => {
    const publish = e.status === 'draft';
    const label = publish ? t('common.publish') : t('exercises.unpublish');
    const r = await act.run((signal) => (publish ? getApi().exercises.publish(e.id, { signal }) : getApi().exercises.unpublish(e.id, { signal })), { kind: 'action', label });
    if (r.ok) toast.show(t(publish ? 'exercises.toast_published' : 'exercises.toast_unpublished'), 'success', { key: 'ex-row' });
    else if (r.error.kind === 'conflict' || r.error.kind === 'validation' || r.error.kind === 'not_found') {
      toast.show(t('exercises.row_blocked', { name: e.name, reason: blockedText(r.error) }), 'warning', { key: 'ex-row' });
    }
  };

  const items = (e: AdminExercise): MenuItem[] => {
    const out: MenuItem[] = [];
    if (can.publish) {
      out.push(e.status === 'draft'
        ? { id: 'publish', label: t('common.publish'), icon: 'publish', onSelect: () => void setStatus(e) }
        : { id: 'unpublish', label: t('exercises.unpublish'), icon: 'unpublished', onSelect: () => void setStatus(e) });
    }
    if (can.media) out.push({ id: 'media', label: t('nav.media'), icon: 'perm_media', onSelect: () => go(`/media/${e.id}`) });
    if (can.mapping) out.push({ id: 'mapping', label: t('nav.mapping'), icon: 'workflow', onSelect: () => go(`/mapping/${e.id}`) });
    if (can.delete) out.push({ id: 'delete', label: t('common.delete'), icon: 'delete', danger: true, onSelect: () => setDeleting(e) });
    return out;
  };

  const cell = (e: AdminExercise) => {
    const editLabel = t('exercises.edit_item', { name: e.name });
    return (
      <div className="row-icons">
        {can.edit && <IconButton icon="edit" label={editLabel} title={editLabel} onClick={() => go(`/exercises/${e.id}`)} />}
        <MenuButton iconOnly icon="more_horiz" label={t('exercises.more_actions', { name: e.name })} items={items(e)} />
      </div>
    );
  };

  const dialog = deleting && (
    <ConfirmDialog open id="ex-row-delete" danger title={t('exercises.delete_title', { name: deleting.name })} body={t('exercises.delete_body')}
      confirmLabel={t('exercises.delete_confirm')} onCancel={() => setDeleting(null)}
      run={(signal) => getApi().exercises.delete(deleting.id, { signal })}
      onDone={() => { setDeleting(null); toast.show(t('exercises.toast_deleted'), 'success', { key: 'ex-row' }); }}
      onError={(err) => { setDeleting(null); toast.show(t('exercises.row_blocked', { name: deleting.name, reason: blockedText(err) }), 'warning', { key: 'ex-row' }); }} />
  );

  return { cell, dialog, statusSlot: act.statusSlot };
}
