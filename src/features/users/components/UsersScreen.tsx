'use client';
/* 2 Users: search (debounced) + Plan / Status / Role filters, a sortable paginated table. Names open User details.
   Sample data. The result count is announced when the filters change. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { t, tn } from '@/shared/copy';
import { useDebounced } from '@/shared/hooks/useDebounced';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useQuery } from '@/shared/lib/api/query';
import { fmtDate } from '@/shared/lib/format';
import { pickOption as pick, roleLabel } from '@/shared/lib/people';
import { useAnnounce } from '@/shared/store/announce';
import { AppLink } from '@/shared/store/navGuard';
import type { AdminUser } from '@/shared/types/data';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { SelectField } from '@/shared/ui/Field';
import { SearchField } from '@/shared/ui/SearchField';
import { EmptyState, LoadState } from '@/shared/ui/States';
import { SampleTag, Tag } from '@/shared/ui/Tag';
import { filterUsers, hasFilters, NO_FILTERS, PLANS, ROLES, STATUSES, type UserFilters } from '../lib/users';
import { PlanTag, UserStatusTag } from './UserTags';

const COLUMNS: Column<AdminUser>[] = [
  {
    id: 'name', header: t('users.col_name'), rowHeader: true, sortValue: (u) => u.display_name,
    cell: (u) => <><AppLink className="lnk" href={`/users/${encodeURIComponent(u.id)}`}>{u.display_name}</AppLink>{u.demo_user && <> <Tag>{t('users.demo_user_tag')}</Tag></>}</>,
  },
  { id: 'email', header: t('users.col_email'), cell: (u) => u.email, sortValue: (u) => u.email },
  { id: 'plan', header: t('users.col_plan'), cell: (u) => <PlanTag plan={u.plan} />, sortValue: (u) => u.plan },
  { id: 'status', header: t('users.col_status'), cell: (u) => <UserStatusTag status={u.status} />, sortValue: (u) => u.status },
  { id: 'role', header: t('users.col_role'), cell: (u) => roleLabel(u.role), sortValue: (u) => roleLabel(u.role) },
  { id: 'joined', header: t('users.col_joined'), cell: (u) => fmtDate(u.joined), sortValue: (u) => u.joined },
  { id: 'last_active', header: t('users.col_last_active'), cell: (u) => fmtDate(u.last_active), sortValue: (u) => u.last_active },
  { id: 'workouts', header: t('users.col_workouts'), cell: (u) => u.workouts_logged, sortValue: (u) => u.workouts_logged, num: true },
];

const PLAN_OPTS = PLANS.map((v) => ({ value: v, label: t(v === 'free' ? 'users.plan_free' : 'users.plan_premium') }));
const STATUS_OPTS = STATUSES.map((v) => ({ value: v, label: t(v === 'active' ? 'users.status_active' : 'users.status_suspended') }));
const ROLE_OPTS = ROLES.map((v) => ({ value: v, label: roleLabel(v) }));

function UsersList({ users }: { users: AdminUser[] }) {
  const [f, setF] = useState<UserFilters>(NO_FILTERS);
  const q = useDebounced(f.q, 200);
  const applied = useMemo(() => ({ ...f, q }), [f, q]);
  const rows = useMemo(() => filterUsers(users, applied), [users, applied]);
  const say = useAnnounce();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    say(tn('common.results_announce', rows.length));
  }, [rows.length, applied, say]);
  const set = (patch: Partial<UserFilters>) => setF((cur) => ({ ...cur, ...patch }));
  const clear = () => setF(NO_FILTERS);
  const active = hasFilters(f);

  return (
    <>
      <div className="toolbar">
        <SearchField label={t('users.search_label')} placeholder={t('users.search_placeholder')} value={f.q} onChange={(v) => set({ q: v })} />
        <SelectField label={t('users.filter_plan')} placeholder={t('common.all')} options={PLAN_OPTS} value={f.plan} onChange={(e) => set({ plan: pick(PLANS, e.target.value) })} />
        <SelectField label={t('users.filter_status')} placeholder={t('common.all')} options={STATUS_OPTS} value={f.status} onChange={(e) => set({ status: pick(STATUSES, e.target.value) })} />
        <SelectField label={t('users.filter_role')} placeholder={t('common.all')} options={ROLE_OPTS} value={f.role} onChange={(e) => set({ role: pick(ROLES, e.target.value) })} />
        {active && <Button variant="ghost" onClick={clear}>{t('common.clear_filters')}</Button>}
      </div>
      <DataTable
        label={t('users.title')}
        rows={rows}
        total={users.length}
        rowKey={(u) => u.id}
        columns={COLUMNS}
        empty={<EmptyState text={t('users.empty_title')} action={<Button onClick={clear}>{t('users.empty_action')}</Button>} />}
      />
    </>
  );
}

export function UsersScreen() {
  const q = useQuery('users', (api, signal) => api.users.list({ signal }));
  return (
    <div className="screen">
      <PageHeader title={t('users.title')} tags={<SampleTag />} />
      <LoadState q={q} area="users">{(users) => <UsersList users={users} />}</LoadState>
    </div>
  );
}
