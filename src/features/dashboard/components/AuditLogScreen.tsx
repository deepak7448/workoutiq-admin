'use client';
/* 1a All changes: the whole audit log, newest first (sample data). When · Who · Role · Action (the verb and its
   item in one sentence), paginated. */
import { useMemo } from 'react';
import { t } from '@/shared/copy';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useQuery } from '@/shared/lib/api/query';
import type { AuditRow } from '@/shared/lib/api/types';
import { fmtWhen } from '@/shared/lib/format';
import { roleLabel } from '@/shared/lib/people';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { LinkButton } from '@/shared/ui/LinkButton';
import { EmptyState, LoadState } from '@/shared/ui/States';
import { SampleTag } from '@/shared/ui/Tag';
import { AccessDenied } from '@/features/auth/components/AccessDenied';
import { useCan } from '@/features/auth/components/Can';
import { actionSentence } from '../lib/audit';

interface Line { e: AuditRow; when: string; role: string; action: string }

const COLUMNS: Column<Line>[] = [
  { id: 'when', header: t('audit_log.col_when'), cell: (r) => <span className="mono">{r.when}</span>, sortValue: (r) => r.e.when },
  { id: 'who', header: t('audit_log.col_who'), cell: (r) => r.e.who_name, rowHeader: true, sortValue: (r) => r.e.who_name },
  { id: 'role', header: t('audit_log.col_role'), cell: (r) => r.role, sortValue: (r) => r.role },
  { id: 'action', header: t('audit_log.col_action'), cell: (r) => r.action, wrap: true },
];

function AuditTable({ rows }: { rows: AuditRow[] }) {
  // labels are computed once per load, not per render of a row
  const lines = useMemo(() => rows.map((e) => ({ e, when: fmtWhen(e.when), role: roleLabel(e.role), action: actionSentence(e) })), [rows]);
  return (
    <DataTable
      label={t('audit_log.title')}
      rows={lines}
      rowKey={(r) => r.e.id}
      columns={COLUMNS}
      empty={<EmptyState text={t('audit_log.empty_title')} action={<LinkButton href="/dashboard">{t('audit_log.empty_action')}</LinkButton>} />}
    />
  );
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
        tags={<SampleTag />}
      />
      <LoadState q={q} area="dashboard">{(rows) => <AuditTable rows={rows} />}</LoadState>
    </div>
  );
}
