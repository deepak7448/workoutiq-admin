'use client';
/* 11 User reports: Type and Status filters, newest first, paginated. The type opens the report. Sample data. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { t, tn } from '@/shared/copy';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useQuery } from '@/shared/lib/api/query';
import type { ReportView } from '@/shared/lib/api/types';
import { fmtWhen } from '@/shared/lib/format';
import { pickOption as pick } from '@/shared/lib/people';
import { useAnnounce } from '@/shared/store/announce';
import { AppLink } from '@/shared/store/navGuard';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { SelectField } from '@/shared/ui/Field';
import { EmptyState, LoadState } from '@/shared/ui/States';
import { SampleTag } from '@/shared/ui/Tag';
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

function ReportsList({ reports }: { reports: ReportView[] }) {
  const [f, setF] = useState<ReportFilters>(NO_FILTERS);
  const rows = useMemo(() => filterReports(reports, f), [reports, f]);
  const say = useAnnounce();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    say(tn('common.results_announce', rows.length));
  }, [rows.length, f, say]);
  const clear = () => setF(NO_FILTERS);
  const onlyOpen = f.status === 'open' && !f.type;

  return (
    <>
      <div className="toolbar">
        <SelectField label={t('reports.filter_type')} placeholder={t('common.all')} options={TYPE_OPTS} value={f.type} onChange={(e) => setF((c) => ({ ...c, type: pick(TYPES, e.target.value) }))} />
        <SelectField label={t('reports.filter_status')} placeholder={t('common.all')} options={STATUS_OPTS} value={f.status} onChange={(e) => setF((c) => ({ ...c, status: pick(STATUSES, e.target.value) }))} />
        {(f.type || f.status) && <Button variant="ghost" onClick={clear}>{t('common.clear_filters')}</Button>}
      </div>
      <DataTable
        label={t('reports.title')}
        rows={rows}
        total={reports.length}
        rowKey={(r) => r.id}
        columns={COLUMNS}
        initialSort={{ id: 'created', dir: 'descending' }}
        empty={onlyOpen
          ? <EmptyState text={t('reports.empty_open')} action={<Button onClick={clear}>{t('reports.empty_open_action')}</Button>} />
          : <EmptyState text={t('reports.empty_title')} action={<Button onClick={clear}>{t('reports.empty_action')}</Button>} />}
      />
    </>
  );
}

export function ReportsScreen() {
  const q = useQuery('reports', (api, signal) => api.reports.list({ signal }));
  return (
    <div className="screen">
      <PageHeader title={t('reports.title')} tags={<SampleTag />} />
      <LoadState q={q} area="reports">{(rows) => <ReportsList reports={rows} />}</LoadState>
    </div>
  );
}
