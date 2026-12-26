'use client';
/* 2 Users: search (debounced) + Plan / Status / Role / Last active filters and the table. The server searches, filters, sorts and
   sends 25 rows a page (usePages + Pager). Names open User details (a click anywhere on the row does too; the name
   link is the keyboard path). */
import { useCallback, useState } from 'react';
import { t, tk } from '@/shared/copy';
import { usePages } from '@/shared/hooks/usePages';
import { PageHeader } from '@/shared/layout/PageHeader';
import { pickOption as pick } from '@/shared/lib/people';
import { AppLink, useGuardedNavigate } from '@/shared/store/navGuard';
import type { AdminUser } from '@/shared/types/data';
import { Avatar } from '@/shared/ui/Avatar';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { Pager } from '@/shared/ui/Pager';
import { RelativeDate } from '@/shared/ui/RelativeDate';
import { SearchField } from '@/shared/ui/SearchField';
import type { UsersSummary } from '@/shared/lib/api/types';
import { SelectMenuField } from '@/shared/ui/SelectMenu';
import { SummaryTiles, type TileDef } from '@/shared/ui/SummaryTiles';
import { TablePanel } from '@/shared/ui/TablePanel';
import { EmptyState, LoadState, NoMatchState } from '@/shared/ui/States';
import { hasFilters, LAST_ACTIVE, NO_FILTERS, PLANS, ROLE_OPTIONS, ROLES, STATUSES, type UserFilters } from '../lib/users';
import { PlanTag, RoleTag, UserStatusTag } from './UserTags';

const userHref = (u: AdminUser) => `/users/${encodeURIComponent(u.id)}`;

const COLUMNS: Column<AdminUser>[] = [
  {
    id: 'name', header: t('users.col_name'), rowHeader: true, sortable: true,
    cell: (u) => <AppLink className="lnk" href={userHref(u)}><Avatar name={u.display_name} />{u.display_name}</AppLink>,
  },
  { id: 'email', header: t('users.col_email'), cell: (u) => u.email, sortable: true, muted: true },
  { id: 'plan', header: t('users.col_plan'), cell: (u) => <PlanTag plan={u.plan} />, sortable: true },
  { id: 'status', header: t('users.col_status'), cell: (u) => <UserStatusTag status={u.status} />, sortable: true },
  { id: 'role', header: t('users.col_role'), cell: (u) => <RoleTag role={u.role} />, sortable: true },
  { id: 'joined', header: t('users.col_joined'), cell: (u) => <RelativeDate value={u.joined} />, sortable: true, nowrap: true },
  { id: 'last_active', header: t('users.col_last_active'), cell: (u) => (u.last_active ? <RelativeDate value={u.last_active} /> : t('common.never')), sortable: true, nowrap: true },
  { id: 'workouts', header: t('users.col_workouts'), cell: (u) => u.workouts_logged, sortable: true, num: true },
];

const PLAN_OPTS = PLANS.map((v) => ({ value: v, label: t(v === 'free' ? 'users.plan_free' : 'users.plan_premium') }));
const STATUS_OPTS = STATUSES.map((v) => ({ value: v, label: t(v === 'active' ? 'users.status_active' : 'users.status_suspended') }));
const LAST_ACTIVE_OPTS = LAST_ACTIVE.map((v) => ({ value: v, label: tk(`users.last_active_${v}`) }));

const TILES: TileDef<UsersSummary>[] = [
  { label: t('users.tile_total'), icon: 'group', tone: 'accent', value: (s) => s.total },
  { label: t('users.tile_active_7d'), icon: 'calendar_month', tone: 'violet', value: (s) => s.active_7d },
  { label: t('users.tile_premium'), icon: 'crown', tone: 'gold', value: (s) => s.premium },
  { label: t('users.tile_suspended'), icon: 'block', tone: 'neutral', value: (s) => s.suspended },
];

export function UsersScreen() {
  const [f, setF] = useState<UserFilters>(NO_FILTERS);
  const { q, ...filters } = f;
  const list = usePages('users', (api, o) => api.users.list(o), filters, { search: q, initialSort: { sort: 'joined', order: 'desc' } });
  const go = useGuardedNavigate();
  const set = (patch: Partial<UserFilters>) => setF((cur) => ({ ...cur, ...patch }));
  const clear = useCallback(() => setF(NO_FILTERS), []);
  return (
    <div className="screen">
      <PageHeader title={t('users.title')} lead={t('users.lead')} />
      <SummaryTiles name="users" load={(api, signal) => api.users.summary({ signal })} tiles={TILES} />
      <TablePanel toolbar={<>
        <SearchField label={t('users.search_label')} placeholder={t('users.search_placeholder')} value={f.q} onChange={(v) => set({ q: v })} />
        <SelectMenuField filter label={t('users.filter_plan')} placeholder={t('common.all')} options={PLAN_OPTS} value={f.plan} onChange={(v) => set({ plan: pick(PLANS, v) })} />
        <SelectMenuField filter label={t('users.filter_status')} placeholder={t('common.all')} options={STATUS_OPTS} value={f.status} onChange={(v) => set({ status: pick(STATUSES, v) })} />
        <SelectMenuField filter label={t('users.filter_role')} placeholder={t('common.all')} options={ROLE_OPTIONS} value={f.role} onChange={(v) => set({ role: pick(ROLES, v) })} />
        <SelectMenuField filter label={t('users.filter_last_active')} placeholder={t('users.last_active_any')} options={LAST_ACTIVE_OPTS} value={f.last_active}
          onChange={(v) => set({ last_active: pick(LAST_ACTIVE, v) })} />
        {hasFilters(f) && <Button variant="ghost" onClick={clear}>{t('common.clear_filters')}</Button>}
      </>}>
        <LoadState q={list.query} area="users">{(page) => (
          <>
            <DataTable
              label={t('users.title')}
              rows={page.items}
              rowKey={(u) => u.id}
              columns={COLUMNS}
              server={{ sort: list.sort, onSort: list.sortBy, busy: list.busy }}
              onRowClick={(u) => go(userHref(u))}
              empty={hasFilters(f) ? <NoMatchState text={t('users.empty_title')} clearLabel={t('users.empty_action')} onClear={clear} /> : <EmptyState text={t('users.empty_title')} />}
            />
            <Pager pager={list.pager} />
          </>
        )}</LoadState>
      </TablePanel>
    </div>
  );
}
