'use client';
/* 11 User reports: Type and Status filters, newest first. The type opens the report. The server filters by status
   and sends a page at a time (Load more); Type narrows the rows loaded (the server has no type filter). */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { t, tn } from '@/shared/copy';
import { PageHeader } from '@/shared/layout/PageHeader';
import { usePages } from '@/shared/hooks/usePages';
import { getApi } from '@/shared/lib/api';
import { useQuery } from '@/shared/lib/api/query';
import type { Page, ReportView } from '@/shared/lib/api/types';
import { fmtWhen } from '@/shared/lib/format';
import { pickOption as pick } from '@/shared/lib/people';
import { useAnnounce } from '@/shared/store/announce';
import { AppLink } from '@/shared/store/navGuard';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { SelectField } from '@/shared/ui/Field';
import { LoadMore } from '@/shared/ui/LoadMore';
import { EmptyState, LoadState } from '@/shared/ui/States';
import { filterReports, NO_FILTERS, STATUSES, TYPES, statusLabel, typeLabel, type ReportFilters } from '../lib/reports';
import { ReportStatusTag } from './ReportStatusTag';

const NONE = <><span aria-hidden="true">—</span><span className="sr-only">{t('common.none')}</span></>;

const COLUMNS: Column<ReportView>[] = [
  { id: 'created', header: t('reports.col_created'), cell: (r) => <span className="mono">{fmtWhen(r.created)}</span>, sortValue: (r) => r.created },
  {
    id: 'type', header: t('reports.col_type'), rowHeader: true, sortValue: (r) => typeLabel(r.type),
    cell: (r) => <AppLink className="lnk" href={`/reports/${encodeURIComponent(r.id)}`}>{typeLabel(r.type)}</AppLink>,
  },
  { id: 'about', header: t('reports.col_about'), cell: (r) => r.about?.name ?? NONE, sortValue: (r) => r.about?.name ?? '' },
  { id: 'description', header: t('reports.col_description'), cell: (r) => r.description, wrap: true },
  { id: 'status', header: t('reports.col_status'), cell: (r) => <ReportStatusTag status={r.status} />, sortValue: (r) => STATUSES.indexOf(r.status) },
  { id: 'assigned', header: t('reports.col_assigned'), cell: (r) => r.assignee_name ?? t('reports.unassigned'), sortValue: (r) => r.assignee_name ?? '' },
];

const TYPE_OPTS = TYPES.map((v) => ({ value: v, label: typeLabel(v) }));
const STATUS_OPTS = STATUSES.map((v) => ({ value: v, label: statusLabel(v) }));

function ReportsTable({ first, f, onClear }: { first: Page<ReportView>; f: ReportFilters; onClear: () => void }) {
  const { status } = f;
  const more = useCallback((cursor: string, signal: AbortSignal) => getApi().reports.list({ status, cursor, signal }), [status]);
  const pages = usePages(first, more);
  const rows = useMemo(() => filterReports(pages.items, f), [pages.items, f]);
  const say = useAnnounce();
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    say(tn('common.results_announce', rows.length));
  }, [rows.length, f, say]);
  const onlyOpen = f.status === 'open' && !f.type;
  return (
    <>
      <DataTable
        label={t('reports.title')}
        rows={rows}
        total={pages.items.length}
        rowKey={(r) => r.id}
        columns={COLUMNS}
        initialSort={{ id: 'created', dir: 'descending' }}
        empty={onlyOpen
          ? <EmptyState text={t('reports.empty_open')} action={<Button onClick={onClear}>{t('reports.empty_open_action')}</Button>} />
          : <EmptyState text={t('reports.empty_title')} action={<Button onClick={onClear}>{t('reports.empty_action')}</Button>} />}
      />
      <LoadMore pages={pages} />
    </>
  );
}

export function ReportsScreen() {
  const [f, setF] = useState<ReportFilters>(NO_FILTERS);
  const q = useQuery(`reports:${f.status}`, (api, signal) => api.reports.list({ status: f.status, signal }));
  const clear = useCallback(() => setF(NO_FILTERS), []);
  return (
    <div className="screen">
      <PageHeader title={t('reports.title')} />
      <div className="toolbar">
        <SelectField label={t('reports.filter_type')} placeholder={t('common.all')} options={TYPE_OPTS} value={f.type} onChange={(e) => setF((c) => ({ ...c, type: pick(TYPES, e.target.value) }))} />
        <SelectField label={t('reports.filter_status')} placeholder={t('common.all')} options={STATUS_OPTS} value={f.status} onChange={(e) => setF((c) => ({ ...c, status: pick(STATUSES, e.target.value) }))} />
        {(f.type || f.status) && <Button variant="ghost" onClick={clear}>{t('common.clear_filters')}</Button>}
      </div>
      <LoadState q={q} area="reports">{(first) => <ReportsTable first={first} f={f} onClear={clear} />}</LoadState>
    </div>
  );
}
