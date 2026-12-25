'use client';
/* 1a All changes: the whole audit log, newest first. When · Who · Role · Action (the verb and its item in one
   sentence). The server sorts and sends 25 rows a page (usePages + Pager). */
import { useMemo } from 'react';
import { t } from '@/shared/copy';
import { PageHeader } from '@/shared/layout/PageHeader';
import type { AuditRow } from '@/shared/lib/api/types';
import { usePages, type Pages } from '@/shared/hooks/usePages';
import { fmtWhen } from '@/shared/lib/format';
import { roleLabel } from '@/shared/lib/people';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { LinkButton } from '@/shared/ui/LinkButton';
import { Pager } from '@/shared/ui/Pager';
import { TablePanel } from '@/shared/ui/TablePanel';
import { EmptyState, LoadState } from '@/shared/ui/States';
import { AccessDenied } from '@/features/auth/components/AccessDenied';
import { useCan } from '@/features/auth/components/Can';
import { actionSentence, whoLabel } from '../lib/audit';

interface Line { e: AuditRow; when: string; who: string; role: string; action: string }

const COLUMNS: Column<Line>[] = [
  { id: 'when', header: t('audit_log.col_when'), cell: (r) => <span className="mono">{r.when}</span>, sortable: true },
  { id: 'who', header: t('audit_log.col_who'), cell: (r) => r.who, rowHeader: true, sortable: true },
  { id: 'role', header: t('audit_log.col_role'), cell: (r) => r.role, sortable: true },
  { id: 'action', header: t('audit_log.col_action'), cell: (r) => r.action, wrap: true },
];

const NO_FILTERS = {};

function AuditTable({ rows, list }: { rows: AuditRow[]; list: Pages }) {
  // labels are computed once per page, not per render of a row
  const lines = useMemo(() => rows.map((e) => ({ e, when: fmtWhen(e.when), who: whoLabel(e), role: roleLabel(e.role), action: actionSentence(e) })), [rows]);
  return (<>
    <DataTable
      label={t('audit_log.title')}
      rows={lines}
      rowKey={(r) => r.e.id}
      columns={COLUMNS}
      server={{ sort: list.sort, onSort: list.sortBy, busy: list.busy }}
      empty={<EmptyState text={t('audit_log.empty_title')} action={<LinkButton href="/dashboard">{t('audit_log.empty_action')}</LinkButton>} />}
    />
    <Pager pager={list.pager} />
  </>);
}

/** Without audit.view the page is refused before anything is requested (the server answers 403). */
export function AuditLogScreen() {
  return useCan('audit', 'view') ? <AuditLog /> : <AccessDenied area="audit" />;
}

function AuditLog() {
  const list = usePages('audit', (api, o) => api.audit.list(o), NO_FILTERS, { initialSort: { sort: 'when', order: 'desc' } });
  return (
    <div className="screen">
      <PageHeader
        title={t('audit_log.title')}
        crumbs={[{ label: t('nav.dashboard'), href: '/dashboard' }, { label: t('audit_log.title') }]}
      />
      <TablePanel>
        <LoadState q={list.query} area="dashboard">{(page) => <AuditTable rows={page.items} list={list} />}</LoadState>
      </TablePanel>
    </div>
  );
}
