'use client';
/* 2a User details, one overview page (user mockup 2026-12-25): the profile header (avatar, name, tags, email and
   dates; no buttons: every action is in the Account actions card, user 2026-12-25), then two columns from 1100px: Account details + Account actions on
   the left, Activity summary + Recent activity on the right. Only actions the signed-in person can do are shown
   (userActions); every change is confirmed (UserDialogs). The API enforces the same rules. A change re-reads the
   user and the activity (lib/api/changes). */
import { useState } from 'react';
import { t } from '@/shared/copy';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useQuery } from '@/shared/lib/api/query';
import { fmtDate } from '@/shared/lib/format';
import type { AdminUser } from '@/shared/types/admin';
import { Avatar } from '@/shared/ui/Avatar';
import { RelativeDate } from '@/shared/ui/RelativeDate';
import { LoadState } from '@/shared/ui/States';
import { useSession } from '@/features/auth/lib/session';
import { userActions } from '../lib/users';
import { AccountActionsCard } from './AccountActionsCard';
import { AccountDetailsCard } from './AccountDetailsCard';
import { ActivityCards } from './ActivityCards';
import { UserDialogs, type UserDialog } from './UserDialogs';
import { PlanTag, RoleTag, UserStatusTag } from './UserTags';

/** The page's range: the mockup's 14 days, no picker. */
const ACTIVITY_DAYS = 14;

/** The muted line under the name: email, when they joined, when they were last active. */
function ProfileLine({ u }: { u: AdminUser }) {
  return (
    <>
      {u.email} · {t('users.joined_on', { date: fmtDate(u.joined) })} · {u.last_active
        ? <>{t('users.last_active_label')} <RelativeDate value={u.last_active} /></>
        : t('users.never_active')}
    </>
  );
}

function ProfileTags({ u }: { u: AdminUser }) {
  return <><PlanTag plan={u.plan} /><UserStatusTag status={u.status} /><RoleTag role={u.role} asTag /></>;
}

export function UserDetailScreen({ id }: { id: string }) {
  // both reads start together (no waterfall); any change re-reads both
  const q = useQuery(`user:${id}`, (api, signal) => api.users.get(id, { signal }));
  const activity = useQuery(`user-activity:${id}`, (api, signal) => api.users.activity(id, { days: ACTIVITY_DAYS, signal }));
  const me = useSession();
  const [open, setOpen] = useState<UserDialog>(null);
  const close = () => setOpen(null);
  const u = q.data;
  const crumbs = [{ label: t('users.title'), href: '/users' }, { label: u?.display_name ?? t('users.detail_title') }];

  if (!me) return null;
  const actions = u ? userActions(me, u) : null;

  return (
    <div className="screen">
      <PageHeader
        title={u?.display_name ?? t('users.detail_title')}
        crumbs={crumbs}
        media={u && <Avatar name={u.display_name} size="lg" />}
        tags={u && <ProfileTags u={u} />}
        lead={u && <ProfileLine u={u} />}
      />
      <LoadState q={q} area="users" shape="cards" back="/users">
        {(user) => {
          const allowed = userActions(me, user);
          return (
            <div className="user-cols">
              <div className="stack">
                <AccountDetailsCard u={user} me={me} actions={allowed} onPickRole={(role) => setOpen({ role })} />
                {(allowed.reset || allowed.status || allowed.delete) && (
                  <AccountActionsCard
                    u={user}
                    actions={allowed}
                    onReset={() => setOpen('reset')}
                    onStatus={() => setOpen('status')}
                    onDelete={() => setOpen('delete')}
                  />
                )}
              </div>
              <div className="stack">
                <LoadState q={activity} area="user_activity" shape="cards" inline>{(a) => <ActivityCards activity={a} />}</LoadState>
              </div>
            </div>
          );
        }}
      </LoadState>
      {u && actions && <UserDialogs u={u} actions={actions} open={open} onClose={close} />}
    </div>
  );
}
