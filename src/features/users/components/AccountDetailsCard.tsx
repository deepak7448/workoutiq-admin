'use client';
/* User details: the Account details card. Email and user ID with copy buttons, plan (changed on Subscriptions: plans
   come from the stores), status, role (a select for admins, never on their own account), joined and last active. No
   password or health data; staff accounts say why an action is missing. */
import { t } from '@/shared/copy';
import { fmtDate } from '@/shared/lib/format';
import { can } from '@/shared/lib/rbac';
import { useToast } from '@/shared/store/toast';
import type { AdminUser, Session } from '@/shared/types/admin';
import type { UserRole } from '@/shared/types/data';
import { IconButton } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { KeyValueTable } from '@/shared/ui/KeyValueTable';
import { RelativeDate } from '@/shared/ui/RelativeDate';
import { SelectMenuField } from '@/shared/ui/SelectMenu';
import { NoteBox } from '@/shared/ui/States';
import { ROLE_OPTIONS, type UserActions } from '../lib/users';
import { PlanTag, RoleTag, UserStatusTag } from './UserTags';

/** Why a staff account has fewer actions (null for app users). */
function staffNoteKey(u: AdminUser, me: Session) {
  if (u.role === 'user') return null;
  if (u.id === me.userId) return 'users.staff_self_note' as const;
  if (me.role === 'admin') return 'users.staff_cant_delete' as const;
  return can(me.role, 'users', 'edit') ? 'users.staff_admin_only_note' as const : null;
}

function useCopy() {
  const toast = useToast();
  return async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.show(t('users.toast_copied'), 'success', { key: 'copy' });
    } catch {
      // no clipboard (an http page) or the browser refused
      toast.show(t('users.copy_failed'), 'error', { key: 'copy' });
    }
  };
}

export function AccountDetailsCard({ u, me, actions, onPickRole }: {
  u: AdminUser; me: Session; actions: UserActions; onPickRole: (role: UserRole) => void;
}) {
  const copy = useCopy();
  const note = staffNoteKey(u, me);
  const role = actions.role ? (
    <SelectMenuField
      id="user-role-select"
      label={t('users.col_role')}
      placeholder={null}
      options={ROLE_OPTIONS}
      value={u.role}
      // the select keeps showing the saved role (value={u.role}): the change happens only after the confirm step
      onChange={(v) => onPickRole(v as UserRole)}
    />
  ) : <RoleTag role={u.role} asTag />;

  return (
    <Card title={t('users.card_details')} titleId="user-details-t" icon="person" lead={t('users.detail_privacy_note')}>
      <KeyValueTable rows={[
        {
          id: 'email', label: t('users.col_email'),
          value: <span className="kv-split"><span>{u.email}</span><IconButton icon="copy" label={t('users.copy_email')} onClick={() => copy(u.email)} /></span>,
        },
        {
          id: 'plan', label: t('users.col_plan'),
          value: <PlanTag plan={u.plan} />,
        },
        { id: 'status', label: t('users.col_status'), value: <UserStatusTag status={u.status} /> },
        { id: 'role', label: t('users.col_role'), value: role },
        { id: 'joined', label: t('users.col_joined'), value: fmtDate(u.joined) },
        { id: 'last_active', label: t('users.col_last_active'), value: u.last_active ? <RelativeDate value={u.last_active} /> : t('common.never') },
      ]} />
      {note && (
        <div className="after-table" data-staff-note>
          <NoteBox icon="badge">{t(note)}</NoteBox>
        </div>
      )}
    </Card>
  );
}
