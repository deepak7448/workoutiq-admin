'use client';
/* User details: the confirm step of every change (Suspend / Restore, Reset password, Change role, Delete), each with
   its toast. A refusal the server explains (409 conflict.<reason>, the reset email's wait) is shown as an error
   toast; offline / server errors keep the dialog open (ConfirmDialog). */
import { useRouter } from 'next/navigation';
import { t } from '@/shared/copy';
import { getApi } from '@/shared/lib/api';
import type { ApiError } from '@/shared/lib/api/errors';
import { msgText } from '@/shared/lib/api/msg';
import { roleLabel } from '@/shared/lib/people';
import { useToast } from '@/shared/store/toast';
import type { AdminUser } from '@/shared/types/admin';
import type { UserRole } from '@/shared/types/data';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import type { UserActions } from '../lib/users';
import { DeleteUserDialog } from './DeleteUserDialog';

export type UserDialog = null | 'status' | 'reset' | 'delete' | { role: UserRole };

export function UserDialogs({ u, actions, open, onClose }: { u: AdminUser; actions: UserActions; open: UserDialog; onClose: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const suspend = u.status === 'active';
  const done = (text: string) => { onClose(); toast.show(text, 'success'); };
  const refused = (e: ApiError) => { onClose(); if (e.msg) toast.show(msgText(e.msg), 'error'); };
  const newRole = open && typeof open === 'object' ? open.role : null;

  return (
    <>
      {actions.status && (
        <ConfirmDialog
          open={open === 'status'}
          id="user-status"
          title={t(suspend ? 'users.suspend_title' : 'users.restore_title', { name: u.display_name })}
          body={t(suspend ? 'users.suspend_body' : 'users.restore_body')}
          confirmLabel={t(suspend ? 'users.suspend_confirm' : 'users.restore_confirm')}
          danger={suspend}
          icon={suspend ? 'block' : 'settings_backup_restore'}
          onCancel={onClose}
          run={(signal) => getApi().users.setStatus(u.id, suspend ? 'suspended' : 'active', { signal })}
          onDone={() => done(t(suspend ? 'users.toast_suspended' : 'users.toast_restored'))}
          onError={refused}
        />
      )}
      {actions.reset && (
        <ConfirmDialog
          open={open === 'reset'}
          id="user-reset"
          title={t('users.reset_title', { name: u.display_name })}
          body={t('users.reset_body', { email: u.email })}
          confirmLabel={t('users.reset_confirm')}
          icon="mail"
          onCancel={onClose}
          run={(signal) => getApi().users.sendPasswordReset(u.id, { signal })}
          onDone={() => done(t('users.toast_reset_sent'))}
          onError={refused}
        />
      )}
      {actions.role && (
        <ConfirmDialog
          open={newRole != null}
          id="user-role-change"
          title={t('users.role_title', { name: u.display_name, role: roleLabel(newRole ?? u.role) })}
          // a staff member whose role changes is signed out of the admin (API.md §19)
          body={t(u.role === 'user' ? 'users.role_body' : 'users.role_body_signout')}
          confirmLabel={t('users.role_confirm')}
          icon="shield_check"
          onCancel={onClose}
          run={(signal) => getApi().users.setRole(u.id, newRole ?? u.role, { signal })}
          onDone={() => done(t('users.toast_role_changed'))}
          onError={refused}
        />
      )}
      {actions.delete && (
        <DeleteUserDialog
          user={u}
          open={open === 'delete'}
          onCancel={onClose}
          onDeleted={() => { onClose(); router.push('/users'); toast.show(t('users.toast_deleted'), 'success'); }}
        />
      )}
    </>
  );
}
