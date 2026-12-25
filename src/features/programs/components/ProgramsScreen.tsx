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
import { SelectField } from '@/shared/ui/Field';
import { Pager } from '@/shared/ui/Pager';
import { SearchField } from '@/shared/ui/SearchField';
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

export function ProgramsScreen() {
  const [query, setQuery] = useState('');
  const [f, setF] = useState(NO_FILTERS);
  const list = usePages('programs', (api, o) => api.programs.list(o), f, { search: query, initialSort: { sort: 'name', order: 'asc' } });
  const go = useGuardedNavigate();
  const set = (k: keyof typeof NO_FILTERS) => (e: { target: { value: string } }) => setF((c) => ({ ...c, [k]: e.target.value }));
  const active = Boolean(query.trim() || f.level || f.access || f.status);
  const clear = () => { setQuery(''); setF(NO_FILTERS); };
  return (
    <div className="screen">
      <PageHeader title={t('programs.title')} actions={
        <Can area="programs" action="create" otherwise={<NoCreateNote area="programs" />}>
          <Button variant="primary" icon="add" onClick={() => go('/programs/new')}>{t('programs.add')}</Button>
        </Can>
      } />
      <TablePanel toolbar={<>
        <SearchField label={t('programs.search_label')} placeholder={t('programs.search_placeholder')} value={query} onChange={setQuery} id="p-q" />
        <SelectField label={t('programs.filter_level')} placeholder={t('common.all')} options={LEVELS} value={f.level} onChange={set('level')} />
        <SelectField label={t('programs.filter_access')} placeholder={t('common.all')} options={ACCESS} value={f.access} onChange={set('access')} />
        <SelectField label={t('programs.filter_status')} placeholder={t('common.all')} options={STATUS} value={f.status} onChange={set('status')} />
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
