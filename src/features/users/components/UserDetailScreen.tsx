'use client';
/* 2a User details: the account's facts (no password or health data), Suspend / Restore (users.edit, never your own
   account; staff accounts only by an admin) and Delete (users.delete, app users only). Staff accounts say why an
   action is missing. Every change is confirmed. The API enforces the same rules (and never suspends the last
   active admin). */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { t } from '@/shared/copy';
import { PageHeader } from '@/shared/layout/PageHeader';
import { getApi } from '@/shared/lib/api';
import { msgText } from '@/shared/lib/api/msg';
import { useQuery } from '@/shared/lib/api/query';
import { fmtDate } from '@/shared/lib/format';
import { roleLabel } from '@/shared/lib/people';
import { can } from '@/shared/lib/rbac';
import { useToast } from '@/shared/store/toast';
import type { AdminUser, Session } from '@/shared/types/admin';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { KeyValueTable } from '@/shared/ui/KeyValueTable';
import { LoadState, NoteBox } from '@/shared/ui/States';
import { SampleTag, Tag } from '@/shared/ui/Tag';
import { useSession } from '@/features/auth/lib/session';
import { CardTitle } from '@/shared/ui/Card';
import { DeleteUserDialog } from './DeleteUserDialog';
import { PlanTag, UserStatusTag } from './UserTags';

type Open = null | 'status' | 'delete';

/** Suspend / Restore: users.edit, not your own account, and a staff account only when you are an admin. */
const canSetStatus = (me: Session, u: AdminUser) =>
  can(me.role, 'users', 'edit') && u.id !== me.userId && (u.role === 'user' || me.role === 'admin');

/** Why a staff account has fewer actions (null for app users). */
function staffNoteKey(u: AdminUser, me: Session) {
  if (u.role === 'user') return null;
  if (u.id === me.userId) return 'users.staff_self_note' as const;
  if (me.role === 'admin') return 'users.staff_cant_delete' as const;
  return can(me.role, 'users', 'edit') ? 'users.staff_admin_only_note' as const : null;
}

function UserFacts({ u, me }: { u: AdminUser; me: Session }) {
  const note = staffNoteKey(u, me);
  return (
    <section className="card measure-detail" aria-labelledby="user-facts-t">
      <CardTitle id="user-facts-t">{t('users.detail_title')}</CardTitle>
      <KeyValueTable rows={[
        { id: 'email', label: t('users.col_email'), value: u.email },
        { id: 'plan', label: t('users.col_plan'), value: <PlanTag plan={u.plan} /> },
        { id: 'status', label: t('users.col_status'), value: <UserStatusTag status={u.status} /> },
        { id: 'role', label: t('users.col_role'), value: roleLabel(u.role) },
        { id: 'joined', label: t('users.col_joined'), value: fmtDate(u.joined) },
        { id: 'last_active', label: t('users.col_last_active'), value: fmtDate(u.last_active) },
        { id: 'workouts', label: t('users.col_workouts'), value: String(u.workouts_logged) },
        { id: 'country', label: t('users.detail_country'), value: u.country },
      ]} />
      <div className="after-table"><NoteBox icon="lock">{t('users.detail_privacy_note')}</NoteBox></div>
      {note && (
        <div className="after-table" data-staff-note>
          <NoteBox icon="badge">{t(note)}</NoteBox>
        </div>
      )}
    </section>
  );
}

export function UserDetailScreen({ id }: { id: string }) {
  const q = useQuery(`user:${id}`, (api, signal) => api.users.get(id, { signal }));
  const me = useSession();
  const toast = useToast();
  const router = useRouter();
  const [open, setOpen] = useState<Open>(null);
  const u = q.data;
  const crumbs = [{ label: t('users.title'), href: '/users' }, { label: u?.display_name ?? t('users.detail_title') }];

  if (!me) return null;
  const canStatus = !!u && canSetStatus(me, u);
  const canDelete = !!u && can(me.role, 'users', 'delete') && u.role === 'user';
  const suspend = u?.status === 'active';

  const actions = u && (canStatus || canDelete) ? (
    <>
      {canStatus && (
        <Button icon={suspend ? 'block' : 'settings_backup_restore'} onClick={() => setOpen('status')}>
          {t(suspend ? 'users.suspend' : 'users.restore')}
        </Button>
      )}
      {canDelete && <Button variant="danger" icon="delete" onClick={() => setOpen('delete')}>{t('common.delete')}</Button>}
    </>
  ) : undefined;

  return (
    <div className="screen">
      <PageHeader
        title={u?.display_name ?? t('users.detail_title')}
        crumbs={crumbs}
        tags={<>{u?.demo_user && <Tag>{t('users.demo_user_tag')}</Tag>}<SampleTag /></>}
        actions={actions}
      />
      <LoadState q={q} area="users" shape="cards" back="/users">{(user) => <UserFacts u={user} me={me} />}</LoadState>

      {u && canStatus && (
        <ConfirmDialog
          open={open === 'status'}
          id="user-status"
          title={t(suspend ? 'users.suspend_title' : 'users.restore_title', { name: u.display_name })}
          body={t(suspend ? 'users.suspend_body' : 'users.restore_body')}
          confirmLabel={t(suspend ? 'users.suspend_confirm' : 'users.restore_confirm')}
          danger={suspend}
          icon={suspend ? 'block' : 'settings_backup_restore'}
          onCancel={() => setOpen(null)}
          run={(signal) => getApi().users.setStatus(u.id, suspend ? 'suspended' : 'active', { signal })}
          onDone={() => { setOpen(null); toast.show(t(suspend ? 'users.toast_suspended' : 'users.toast_restored'), 'success'); }}
          onError={(e) => { setOpen(null); if (e.msg) toast.show(msgText(e.msg), 'error'); }}
        />
      )}
      {u && canDelete && (
        <DeleteUserDialog
          user={u}
          open={open === 'delete'}
          onCancel={() => setOpen(null)}
          onDeleted={() => { setOpen(null); router.push('/users'); toast.show(t('users.toast_deleted'), 'success'); }}
        />
      )}
    </div>
  );
}
