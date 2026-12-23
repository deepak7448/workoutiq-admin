'use client';
/* 1 Dashboard: KPI tiles, two charts (lazy), and the six most recent changes with a link to All changes (only with audit.view).
   The server says when the numbers are sample data (DashboardData.sample): then one page-level Sample data tag. */
import dynamic from 'next/dynamic';
import { useMemo } from 'react';
import { t } from '@/shared/copy';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useQuery } from '@/shared/lib/api/query';
import type { DashboardData, Kpi } from '@/shared/lib/api/types';
import { fmtDate, fmtWhen } from '@/shared/lib/format';
import { Card, StatTile } from '@/shared/ui/Card';
import { FeedList } from '@/shared/ui/FeedList';
import { LinkButton } from '@/shared/ui/LinkButton';
import { LoadState } from '@/shared/ui/States';
import { SampleTag } from '@/shared/ui/Tag';
import { useCan } from '@/features/auth/components/Can';
import { auditLine } from '../lib/audit';

const DashboardCharts = dynamic(() => import('./DashboardCharts'), {
  ssr: false,
  loading: () => <div className="cols sec" aria-hidden="true"><i className="sk sk-block" /><i className="sk sk-block" /></div>,
});

const KPI_LABEL: Record<Kpi['id'], 'dashboard.kpi_users' | 'dashboard.kpi_active_this_week' | 'dashboard.kpi_premium' | 'dashboard.kpi_workouts_this_week'> = {
  users: 'dashboard.kpi_users',
  active_this_week: 'dashboard.kpi_active_this_week',
  premium: 'dashboard.kpi_premium',
  workouts_this_week: 'dashboard.kpi_workouts_this_week',
};

function DashboardBody({ d }: { d: DashboardData }) {
  const week = t('dashboard.week_range', { start: fmtDate(d.week.start), end: fmtDate(d.week.end) });
  const canAudit = useCan('audit', 'view');
  const feed = useMemo(() => d.recent.map((e) => ({ id: e.id, text: auditLine(e), meta: fmtWhen(e.when) })), [d.recent]);
  return (
    <>
      <div className="tiles">
        {d.kpis.map((k) => <StatTile key={k.id} value={k.value} label={t(KPI_LABEL[k.id])} note={k.week ? week : undefined} />)}
      </div>
      <DashboardCharts series={d.series} sample={d.sample} />
      {canAudit && <div className="sec">
        <Card
          title={t('dashboard.recent_changes_title')}
          actions={<LinkButton href="/dashboard/audit" size="sm" icon="history">{t('dashboard.recent_changes_view_all')}</LinkButton>}
        >
          {feed.length ? <FeedList items={feed} label={t('dashboard.recent_changes_title')} /> : <p className="muted">{t('dashboard.recent_changes_empty')}</p>}
        </Card>
      </div>}
    </>
  );
}

export function DashboardScreen() {
  const q = useQuery('dashboard', (api, signal) => api.dashboard.get({ signal }));
  return (
    <div className="screen">
      <PageHeader title={t('dashboard.title')} tags={q.data?.sample && <SampleTag />} />
      <LoadState q={q} area="dashboard" shape="tiles">{(d) => <DashboardBody d={d} />}</LoadState>
    </div>
  );
}
