'use client';
/* 1a All changes: the whole audit log, newest first. When · Who · Role · Action (the verb and its item in one
   sentence). The server sends it a page at a time (Load more). */
import { useMemo } from 'react';
import { t } from '@/shared/copy';
import { PageHeader } from '@/shared/layout/PageHeader';
import { getApi } from '@/shared/lib/api';
import { useQuery } from '@/shared/lib/api/query';
import type { AuditRow, Page } from '@/shared/lib/api/types';
import { usePages } from '@/shared/hooks/usePages';
import { fmtWhen } from '@/shared/lib/format';
import { roleLabel } from '@/shared/lib/people';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { LinkButton } from '@/shared/ui/LinkButton';
import { LoadMore } from '@/shared/ui/LoadMore';
import { EmptyState, LoadState } from '@/shared/ui/States';
import { AccessDenied } from '@/features/auth/components/AccessDenied';
import { useCan } from '@/features/auth/components/Can';
import { actionSentence, whoLabel } from '../lib/audit';

interface Line { e: AuditRow; when: string; who: string; role: string; action: string }

const COLUMNS: Column<Line>[] = [
  { id: 'when', header: t('audit_log.col_when'), cell: (r) => <span className="mono">{r.when}</span>, sortValue: (r) => r.e.when },
  { id: 'who', header: t('audit_log.col_who'), cell: (r) => r.who, rowHeader: true, sortValue: (r) => r.who },
  { id: 'role', header: t('audit_log.col_role'), cell: (r) => r.role, sortValue: (r) => r.role },
  { id: 'action', header: t('audit_log.col_action'), cell: (r) => r.action, wrap: true },
];

const moreAudit = (cursor: string, signal: AbortSignal) => getApi().audit.list({ cursor, signal });

function AuditTable({ first }: { first: Page<AuditRow> }) {
  const pages = usePages(first, moreAudit);
  const rows = pages.items;
  // labels are computed once per load, not per render of a row
  const lines = useMemo(() => rows.map((e) => ({ e, when: fmtWhen(e.when), who: whoLabel(e), role: roleLabel(e.role), action: actionSentence(e) })), [rows]);
  return (<>
    <DataTable
      label={t('audit_log.title')}
      rows={lines}
      rowKey={(r) => r.e.id}
      columns={COLUMNS}
      empty={<EmptyState text={t('audit_log.empty_title')} action={<LinkButton href="/dashboard">{t('audit_log.empty_action')}</LinkButton>} />}
    />
    <LoadMore pages={pages} />
  </>);
}

/** Without audit.view the page is refused before anything is requested (the server answers 403). */
export function AuditLogScreen() {
  return useCan('audit', 'view') ? <AuditLog /> : <AccessDenied area="audit" />;
}

function AuditLog() {
  const q = useQuery('audit', (api, signal) => api.audit.list({ signal }));
  return (
    <div className="screen">
      <PageHeader
        title={t('audit_log.title')}
        crumbs={[{ label: t('nav.dashboard'), href: '/dashboard' }, { label: t('audit_log.title') }]}
      />
      <LoadState q={q} area="dashboard">{(first) => <AuditTable first={first} />}</LoadState>
    </div>
  );
}
