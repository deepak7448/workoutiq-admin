'use client';
/* /programs (prototype 8): workout plans with search (debounced), Level / Access / Status filters, a sortable,
   paginated table and the result count announced. Add program for roles with create; the no-create note otherwise. */
import { useEffect, useMemo, useState } from 'react';
import { Can, NoCreateNote } from '@/features/auth/components/Can';
import { t, tn } from '@/shared/copy';
import { useDebounced } from '@/shared/hooks/useDebounced';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useQuery } from '@/shared/lib/api/query';
import { human } from '@/shared/lib/format';
import { useAnnounce } from '@/shared/store/announce';
import { AppLink, useGuardedNavigate } from '@/shared/store/navGuard';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { SelectField } from '@/shared/ui/Field';
import { SearchField } from '@/shared/ui/SearchField';
import { EmptyState, LoadState } from '@/shared/ui/States';
import { StatusTag } from '@/shared/ui/Tag';
import type { AdminProgram } from '@/shared/types/admin';
import { AccessTag } from './AccessTag';

const LEVELS = ['beginner', 'intermediate', 'advanced'].map((v) => ({ value: v, label: human(v) }));
const LEVEL_RANK: Record<string, number> = { beginner: 0, intermediate: 1, advanced: 2 };

const COLUMNS: Column<AdminProgram>[] = [
  { id: 'name', header: t('programs.col_name'), rowHeader: true, sortValue: (p) => p.name, cell: (p) => <AppLink className="lnk" href={`/programs/${encodeURIComponent(p.id)}`}>{p.name}</AppLink> },
  { id: 'days', header: t('programs.col_days'), num: true, sortValue: (p) => p.days_per_week, cell: (p) => p.days_per_week },
  { id: 'level', header: t('programs.col_level'), sortValue: (p) => LEVEL_RANK[p.level] ?? 9, cell: (p) => human(p.level) },
  { id: 'access', header: t('programs.col_access'), sortValue: (p) => p.access, cell: (p) => <AccessTag access={p.access} /> },
  { id: 'routines', header: t('programs.col_routines'), num: true, sortValue: (p) => p.routines.length, cell: (p) => p.routines.length },
  { id: 'status', header: t('programs.col_status'), sortValue: (p) => p.status, cell: (p) => <StatusTag status={p.status} /> },
];

export function ProgramsScreen() {
  const q = useQuery('programs:list', (api, signal) => api.programs.list({ signal }));
  const go = useGuardedNavigate();
  return (
    <div className="screen">
      <PageHeader title={t('programs.title')} actions={
        <Can area="programs" action="create" otherwise={<NoCreateNote area="programs" />}>
          <Button variant="primary" icon="add" onClick={() => go('/programs/new')}>{t('programs.add')}</Button>
        </Can>
      } />
      <LoadState q={q} area="programs">{(rows) => <ProgramList rows={rows} />}</LoadState>
    </div>
  );
}

function ProgramList({ rows }: { rows: AdminProgram[] }) {
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('');
  const [access, setAccess] = useState('');
  const [status, setStatus] = useState('');
  const dq = useDebounced(query.trim().toLowerCase(), 200);
  const say = useAnnounce();
  const filtered = useMemo(() => rows.filter((p) =>
    (!dq || p.name.toLowerCase().includes(dq)) && (!level || p.level === level) && (!access || p.access === access) && (!status || p.status === status)), [rows, dq, level, access, status]);
  const active = Boolean(dq || level || access || status);
  useEffect(() => { if (active) say(tn('common.results_announce', filtered.length)); }, [active, filtered.length, say]);
  const clear = () => { setQuery(''); setLevel(''); setAccess(''); setStatus(''); };

  return (
    <>
      <div className="toolbar">
        <SearchField label={t('programs.search_label')} placeholder={t('programs.search_placeholder')} value={query} onChange={setQuery} id="p-q" />
        <SelectField label={t('programs.filter_level')} placeholder={t('common.all')} options={LEVELS} value={level} onChange={(e) => setLevel(e.target.value)} />
        <SelectField label={t('programs.filter_access')} placeholder={t('common.all')} value={access} onChange={(e) => setAccess(e.target.value)}
          options={[{ value: 'free', label: t('programs.access_free') }, { value: 'premium', label: t('programs.access_premium') }]} />
        <SelectField label={t('programs.filter_status')} placeholder={t('common.all')} value={status} onChange={(e) => setStatus(e.target.value)}
          options={[{ value: 'draft', label: t('common.draft_tag') }, { value: 'published', label: t('common.published_tag') }]} />
        {(query || level || access || status) && <Button variant="ghost" onClick={clear}>{t('common.clear_filters')}</Button>}
      </div>
      <DataTable rows={filtered} total={rows.length} columns={COLUMNS} rowKey={(p) => p.id} label={t('programs.title')}
        empty={<EmptyState text={t('programs.empty_title')} action={active ? <Button onClick={clear}>{t('programs.empty_action')}</Button> : undefined} />} />
    </>
  );
}
