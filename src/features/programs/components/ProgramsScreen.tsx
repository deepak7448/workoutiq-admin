'use client';
/* /programs (prototype 8): workout plans with search (debounced), Level / Access / Status filters, a sortable,
   table the server searches, filters, sorts and pages (25 rows, usePages + Pager). Add program for roles with create; the no-create note otherwise. */
import { useState } from 'react';
import { Can, NoCreateNote } from '@/features/auth/components/Can';
import { t } from '@/shared/copy';
import { usePages } from '@/shared/hooks/usePages';
import { PageHeader } from '@/shared/layout/PageHeader';
import { human } from '@/shared/lib/format';
import { AppLink, useGuardedNavigate } from '@/shared/store/navGuard';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { Pager } from '@/shared/ui/Pager';
import { SearchField } from '@/shared/ui/SearchField';
import type { ProgramsSummary } from '@/shared/lib/api/types';
import { SelectMenuField } from '@/shared/ui/SelectMenu';
import { SummaryTiles, type TileDef } from '@/shared/ui/SummaryTiles';
import { TablePanel } from '@/shared/ui/TablePanel';
import { EmptyState, LoadState, NoMatchState } from '@/shared/ui/States';
import { StatusTag } from '@/shared/ui/Tag';
import type { AdminProgram } from '@/shared/types/admin';
import { AccessTag } from './AccessTag';

const LEVELS = ['beginner', 'intermediate', 'advanced'].map((v) => ({ value: v, label: human(v) }));
const COLUMNS: Column<AdminProgram>[] = [
  { id: 'name', header: t('programs.col_name'), rowHeader: true, sortable: true, cell: (p) => <AppLink className="lnk" href={`/programs/${encodeURIComponent(p.id)}`}>{p.name}</AppLink> },
  { id: 'days', header: t('programs.col_days'), num: true, sortable: true, cell: (p) => p.days_per_week },
  { id: 'level', header: t('programs.col_level'), sortable: true, cell: (p) => human(p.level) },
  { id: 'access', header: t('programs.col_access'), sortable: true, cell: (p) => <AccessTag access={p.access} /> },
  { id: 'routines', header: t('programs.col_routines'), num: true, sortable: true, cell: (p) => p.routines.length },
  { id: 'status', header: t('programs.col_status'), sortable: true, cell: (p) => <StatusTag status={p.status} /> },
];

const ACCESS = [{ value: 'free', label: t('programs.access_free') }, { value: 'premium', label: t('programs.access_premium') }];
const STATUS = [{ value: 'draft', label: t('common.draft_tag') }, { value: 'published', label: t('common.published_tag') }];
const NO_FILTERS = { level: '', access: '', status: '' };

const TILES: TileDef<ProgramsSummary>[] = [
  { label: t('programs.tile_total'), icon: 'calendar_month', tone: 'accent', value: (s) => s.total },
  { label: t('programs.tile_published'), icon: 'check_circle', tone: 'accent', value: (s) => s.published },
  { label: t('programs.tile_draft'), icon: 'edit_note', tone: 'gold', value: (s) => s.draft },
  { label: t('programs.tile_premium'), icon: 'crown', tone: 'violet', value: (s) => s.premium },
];

export function ProgramsScreen() {
  const [query, setQuery] = useState('');
  const [f, setF] = useState(NO_FILTERS);
  const list = usePages('programs', (api, o) => api.programs.list(o), f, { search: query, initialSort: { sort: 'name', order: 'asc' }, numbered: true });
  const go = useGuardedNavigate();
  const set = (k: keyof typeof NO_FILTERS) => (v: string) => setF((c) => ({ ...c, [k]: v }));
  const active = Boolean(query.trim() || f.level || f.access || f.status);
  const clear = () => { setQuery(''); setF(NO_FILTERS); };
  return (
    <div className="screen">
      <PageHeader title={t('programs.title')} actions={
        <Can area="programs" action="create" otherwise={<NoCreateNote area="programs" />}>
          <Button variant="primary" icon="add" onClick={() => go('/programs/new')}>{t('programs.add')}</Button>
        </Can>
      } />
      <SummaryTiles name="programs" load={(api, signal) => api.programs.summary({ signal })} tiles={TILES} />
      <TablePanel toolbar={<>
        <SearchField label={t('programs.search_label')} placeholder={t('programs.search_placeholder')} value={query} onChange={setQuery} id="p-q" />
        <SelectMenuField filter label={t('programs.filter_level')} placeholder={t('common.all')} options={LEVELS} value={f.level} onChange={set('level')} />
        <SelectMenuField filter label={t('programs.filter_access')} placeholder={t('common.all')} options={ACCESS} value={f.access} onChange={set('access')} />
        <SelectMenuField filter label={t('programs.filter_status')} placeholder={t('common.all')} options={STATUS} value={f.status} onChange={set('status')} />
        {active && <Button variant="ghost" onClick={clear}>{t('common.clear_filters')}</Button>}
      </>}>
        <LoadState q={list.query} area="programs">{(page) => (
          <>
            <DataTable rows={page.items} columns={COLUMNS} rowKey={(p) => p.id} label={t('programs.title')}
              server={{ sort: list.sort, onSort: list.sortBy, busy: list.busy }}
              empty={active ? <NoMatchState text={t('programs.empty_title')} clearLabel={t('programs.empty_action')} onClear={clear} /> : <EmptyState text={t('programs.empty_title')} />} />
            <Pager pager={list.pager} />
          </>
        )}</LoadState>
      </TablePanel>
    </div>
  );
}
