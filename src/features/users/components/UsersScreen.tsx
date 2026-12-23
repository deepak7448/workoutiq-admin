'use client';
/* 2 Users: search (debounced) + Plan / Status / Role filters, a sortable table. Names open User details. The server
   filters and sends a page at a time (Load more); the result count is announced when the filters change. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { t, tn } from '@/shared/copy';
import { useDebounced } from '@/shared/hooks/useDebounced';
import { usePages } from '@/shared/hooks/usePages';
import { PageHeader } from '@/shared/layout/PageHeader';
import { getApi } from '@/shared/lib/api';
import { useQuery } from '@/shared/lib/api/query';
import type { Page } from '@/shared/lib/api/types';
import { fmtDate } from '@/shared/lib/format';
import { pickOption as pick, roleLabel } from '@/shared/lib/people';
import { useAnnounce } from '@/shared/store/announce';
import { AppLink } from '@/shared/store/navGuard';
import type { AdminUser } from '@/shared/types/data';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { SelectField } from '@/shared/ui/Field';
import { LoadMore } from '@/shared/ui/LoadMore';
import { SearchField } from '@/shared/ui/SearchField';
import { EmptyState, LoadState } from '@/shared/ui/States';
import { hasFilters, NO_FILTERS, PLANS, ROLES, STATUSES, usersKey, type UserFilters } from '../lib/users';
import { PlanTag, UserStatusTag } from './UserTags';

const COLUMNS: Column<AdminUser>[] = [
  {
    id: 'name', header: t('users.col_name'), rowHeader: true, sortValue: (u) => u.display_name,
    cell: (u) => <AppLink className="lnk" href={`/users/${encodeURIComponent(u.id)}`}>{u.display_name}</AppLink>,
  },
  { id: 'email', header: t('users.col_email'), cell: (u) => u.email, sortValue: (u) => u.email },
  { id: 'plan', header: t('users.col_plan'), cell: (u) => <PlanTag plan={u.plan} />, sortValue: (u) => u.plan },
  { id: 'status', header: t('users.col_status'), cell: (u) => <UserStatusTag status={u.status} />, sortValue: (u) => u.status },
  { id: 'role', header: t('users.col_role'), cell: (u) => roleLabel(u.role), sortValue: (u) => roleLabel(u.role) },
  { id: 'joined', header: t('users.col_joined'), cell: (u) => fmtDate(u.joined), sortValue: (u) => u.joined },
  { id: 'last_active', header: t('users.col_last_active'), cell: (u) => (u.last_active ? fmtDate(u.last_active) : t('common.never')), sortValue: (u) => u.last_active ?? '' },
  { id: 'workouts', header: t('users.col_workouts'), cell: (u) => u.workouts_logged, sortValue: (u) => u.workouts_logged, num: true },
];

const PLAN_OPTS = PLANS.map((v) => ({ value: v, label: t(v === 'free' ? 'users.plan_free' : 'users.plan_premium') }));
const STATUS_OPTS = STATUSES.map((v) => ({ value: v, label: t(v === 'active' ? 'users.status_active' : 'users.status_suspended') }));
const ROLE_OPTS = ROLES.map((v) => ({ value: v, label: roleLabel(v) }));

function UsersTable({ first, filters, onClear }: { first: Page<AdminUser>; filters: UserFilters; onClear: () => void }) {
  const more = useCallback((cursor: string, signal: AbortSignal) => getApi().users.list({ ...filters, cursor, signal }), [filters]);
  const pages = usePages(first, more);
  const say = useAnnounce();
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    say(tn('common.results_announce', first.total));
  }, [first, say]);
  return (
    <>
      <DataTable
        label={t('users.title')}
        rows={pages.items}
        rowKey={(u) => u.id}
        columns={COLUMNS}
        empty={<EmptyState text={t('users.empty_title')} action={hasFilters(filters) ? <Button onClick={onClear}>{t('users.empty_action')}</Button> : undefined} />}
      />
      <LoadMore pages={pages} />
    </>
  );
}

export function UsersScreen() {
  const [f, setF] = useState<UserFilters>(NO_FILTERS);
  const q = useDebounced(f.q, 300);
  const applied = useMemo(() => ({ ...f, q: q.trim() }), [f, q]);
  const list = useQuery(usersKey(applied), (api, signal) => api.users.list({ ...applied, signal }));
  const set = (patch: Partial<UserFilters>) => setF((cur) => ({ ...cur, ...patch }));
  const clear = useCallback(() => setF(NO_FILTERS), []);
  return (
    <div className="screen">
      <PageHeader title={t('users.title')} />
      <div className="toolbar">
        <SearchField label={t('users.search_label')} placeholder={t('users.search_placeholder')} value={f.q} onChange={(v) => set({ q: v })} />
        <SelectField label={t('users.filter_plan')} placeholder={t('common.all')} options={PLAN_OPTS} value={f.plan} onChange={(e) => set({ plan: pick(PLANS, e.target.value) })} />
        <SelectField label={t('users.filter_status')} placeholder={t('common.all')} options={STATUS_OPTS} value={f.status} onChange={(e) => set({ status: pick(STATUSES, e.target.value) })} />
        <SelectField label={t('users.filter_role')} placeholder={t('common.all')} options={ROLE_OPTS} value={f.role} onChange={(e) => set({ role: pick(ROLES, e.target.value) })} />
        {hasFilters(f) && <Button variant="ghost" onClick={clear}>{t('common.clear_filters')}</Button>}
      </div>
      <LoadState q={list} area="users">{(first) => <UsersTable first={first} filters={applied} onClear={clear} />}</LoadState>
    </div>
  );
}
