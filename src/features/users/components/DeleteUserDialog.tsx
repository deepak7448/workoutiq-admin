'use client';
/* Delete a user (admin only): the user's email typed to confirm. A mismatch is a field error under the input (and
   the one-field error toast); the server checks the same rule. Network failures keep the dialog open. */
import { useState } from 'react';
import { t } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { useInvalidToast } from '@/shared/hooks/useInvalidToast';
import { getApi } from '@/shared/lib/api';
import { fieldTexts, msgText } from '@/shared/lib/api/msg';
import type { AdminUser } from '@/shared/types/data';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField } from '@/shared/ui/Field';

const FIELD_ID = 'dlg-email';

export function DeleteUserDialog({ user, open, onCancel, onDeleted }: { user: AdminUser; open: boolean; onCancel: () => void; onDeleted: () => void }) {
  const [typed, setTyped] = useState('');
  const [err, setErr] = useState('');
  const act = useAction('user-delete');
  const invalidToast = useInvalidToast();
  const label = t('users.delete_confirm');

  const close = () => { setTyped(''); setErr(''); onCancel(); };
  const confirm = async () => {
    if (typed.trim() !== user.email) {
      const text = t('users.delete_type_mismatch', { email: user.email });
      setErr(text);
      invalidToast({ email: text }, FIELD_ID);
      return;
    }
    setErr('');
    const r = await act.run((signal) => getApi().users.delete(user.id, typed, { signal }), { kind: 'action', label });
    if (r.ok) { setTyped(''); onDeleted(); return; }
    if (r.error.kind === 'validation') {
      const fe = fieldTexts(r.error.fields);
      setErr(fe.email ?? '');
      invalidToast(fe, FIELD_ID);
    } else if (r.error.kind === 'conflict' && r.error.msg) setErr(msgText(r.error.msg));
  };

  return (
    <Dialog
      open={open}
      alert
      title={t('users.delete_title', { name: user.display_name })}
      description={t('users.delete_body')}
      onClose={close}
      status={act.statusSlot}
      actions={<>
        <Button variant="quiet" onClick={close}>{t('common.cancel')}</Button>
        <Button variant="danger" icon="delete" onClick={confirm} {...act.buttonProps}>{label}</Button>
      </>}
    >
      <TextField
        id={FIELD_ID}
        label={t('users.delete_type_label', { email: user.email })}
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        error={err || undefined}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void confirm(); } }}
      />
    </Dialog>
  );
}
