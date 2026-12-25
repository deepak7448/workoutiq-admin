'use client';
/* 11 User reports: Type and Status filters, newest first. The type opens the report. The server filters, sorts and
   sends 25 rows a page (usePages + Pager). */
import { useCallback, useState } from 'react';
import { t } from '@/shared/copy';
import { PageHeader } from '@/shared/layout/PageHeader';
import { usePages } from '@/shared/hooks/usePages';
import type { ReportView } from '@/shared/lib/api/types';
import { fmtWhen } from '@/shared/lib/format';
import { pickOption as pick } from '@/shared/lib/people';
import { AppLink } from '@/shared/store/navGuard';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { SelectField } from '@/shared/ui/Field';
import { NoValue } from '@/shared/ui/NoValue';
import { Pager } from '@/shared/ui/Pager';
import { TablePanel } from '@/shared/ui/TablePanel';
import { EmptyState, LoadState, NoMatchState } from '@/shared/ui/States';
import { NO_FILTERS, STATUSES, TYPES, statusLabel, typeLabel, type ReportFilters } from '../lib/reports';
import { ReportStatusTag } from './ReportStatusTag';


const COLUMNS: Column<ReportView>[] = [
  { id: 'created', header: t('reports.col_created'), cell: (r) => <span className="mono">{fmtWhen(r.created)}</span>, sortable: true },
  {
    id: 'type', header: t('reports.col_type'), rowHeader: true, sortable: true,
    cell: (r) => <AppLink className="lnk" href={`/reports/${encodeURIComponent(r.id)}`}>{typeLabel(r.type)}</AppLink>,
  },
  { id: 'about', header: t('reports.col_about'), cell: (r) => r.about?.name ?? <NoValue />, sortable: true },
  { id: 'description', header: t('reports.col_description'), cell: (r) => r.description, wrap: true },
  { id: 'status', header: t('reports.col_status'), cell: (r) => <ReportStatusTag status={r.status} />, sortable: true },
  { id: 'assigned', header: t('reports.col_assigned'), cell: (r) => r.assignee_name ?? t('reports.unassigned'), sortable: true },
];

const TYPE_OPTS = TYPES.map((v) => ({ value: v, label: typeLabel(v) }));
const STATUS_OPTS = STATUSES.map((v) => ({ value: v, label: statusLabel(v) }));

export function ReportsScreen() {
  const [f, setF] = useState<ReportFilters>(NO_FILTERS);
  const list = usePages('reports', (api, o) => api.reports.list(o), f, { initialSort: { sort: 'created', order: 'desc' } });
  const clear = useCallback(() => setF(NO_FILTERS), []);
  const onlyOpen = f.status === 'open' && !f.type;
  return (
    <div className="screen">
      <PageHeader title={t('reports.title')} />
      <TablePanel toolbar={<>
        <SelectField label={t('reports.filter_type')} placeholder={t('common.all')} options={TYPE_OPTS} value={f.type} onChange={(e) => setF((c) => ({ ...c, type: pick(TYPES, e.target.value) }))} />
        <SelectField label={t('reports.filter_status')} placeholder={t('common.all')} options={STATUS_OPTS} value={f.status} onChange={(e) => setF((c) => ({ ...c, status: pick(STATUSES, e.target.value) }))} />
        {(f.type || f.status) && <Button variant="ghost" onClick={clear}>{t('common.clear_filters')}</Button>}
      </>}>
        <LoadState q={list.query} area="reports">{(page) => (
          <>
            <DataTable
              label={t('reports.title')}
              rows={page.items}
              rowKey={(r) => r.id}
              columns={COLUMNS}
              server={{ sort: list.sort, onSort: list.sortBy, busy: list.busy }}
              empty={onlyOpen
                ? <EmptyState text={t('reports.empty_open')} action={<Button onClick={clear}>{t('reports.empty_open_action')}</Button>} />
                : <NoMatchState text={t('reports.empty_title')} clearLabel={t('reports.empty_action')} onClear={clear} />}
            />
            <Pager pager={list.pager} />
          </>
        )}</LoadState>
      </TablePanel>
    </div>
  );
}
