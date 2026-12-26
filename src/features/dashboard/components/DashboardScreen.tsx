'use client';
/* 1 Dashboard (user mockup 2026-12-25), top to bottom: the title with the system pill, when this browser
   last read the data and the date range (remembered per browser); four KPI tiles; Quick actions and Needs attention;
   the two charts (lazy) and Recent changes (audit.view only); Content overview and System status.
   The server says when the numbers are sample data (DashboardData.sample): then one page-level Sample data tag. */
import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import { t } from '@/shared/copy';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useQuery } from '@/shared/lib/api/query';
import type { DashboardData, DashboardDays } from '@/shared/lib/api/types';
import { fmtMoment } from '@/shared/lib/format';
import { Icon } from '@/shared/ui/Icon';
import { SelectMenuField } from '@/shared/ui/SelectMenu';
import { LoadState, SkeletonCard } from '@/shared/ui/States';
import { SampleTag, Tag } from '@/shared/ui/Tag';
import { useCan } from '@/features/auth/components/Can';
import { useSession } from '@/features/auth/lib/session';
import { attentionRows, RANGE_DAYS, saveDays, savedDays } from '../lib/dashboard';
import { ContentOverview, SystemStatus } from './ContentAndStatus';
import { KpiTiles } from './KpiTiles';
import { NeedsAttention } from './NeedsAttention';
import { QuickActions } from './QuickActions';
import { RecentChanges } from './RecentChanges';

const DashboardCharts = dynamic(() => import('./DashboardCharts'), {
  ssr: false,
  loading: () => <><SkeletonCard /><SkeletonCard /></>,
});

const RANGE_OPTIONS = RANGE_DAYS.map((days) => ({ value: String(days), label: t('dashboard.range_option', { days }) }));

function DashboardBody({ d }: { d: DashboardData }) {
  const role = useSession()?.role;
  const canAudit = useCan('audit', 'view');
  const attention = useMemo(() => attentionRows(d.attention, role), [d.attention, role]);
  const pending = attention.reduce((sum, row) => sum + row.count, 0);
  return (
    <>
      <KpiTiles kpis={d.kpis} days={d.range.days} pending={pending} />
      <div className="dash-row sec">
        <QuickActions />
        <NeedsAttention rows={attention} />
      </div>
      <div className="dash-row sec">
        <DashboardCharts series={d.series} sample={d.sample} days={d.range.days} />
        {canAudit && <RecentChanges recent={d.recent} />}
      </div>
      <div className="dash-row dash-foot sec">
        <ContentOverview content={d.content} />
        <SystemStatus databaseOk={d.system.database === 'ok'} />
      </div>
    </>
  );
}

export function DashboardScreen() {
  const [days, setDays] = useState<DashboardDays>(savedDays);
  // `at`: when this read succeeded (re-reads after a change update it), shown as "Last updated"
  const q = useQuery(`dashboard:${days}`, (api, signal) => api.dashboard.get({ days, signal }).then((d) => ({ d, at: new Date() })));

  const chooseDays = (value: string) => {
    const next = RANGE_DAYS.find((d) => String(d) === value);
    if (!next) return;
    setDays(next);
    saveDays(next);
  };

  const data = q.data;
  const tags = data?.d.sample && <SampleTag />;
  const actions = <>
    {data && (data.d.system.database === 'ok'
      ? <Tag tone="ok" icon="check_circle">{t('dashboard.system_ok')}</Tag>
      : <Tag tone="warn" icon="warning">{t('dashboard.system_issue')}</Tag>)}
    {data && <time className="cap" dateTime={data.at.toISOString()}>{t('dashboard.last_updated', { when: fmtMoment(data.at) })}</time>}
    <div className="dash-range">
      <Icon name="calendar_month" size="sm" />
      <SelectMenuField label={t('dashboard.range_label')} placeholder={null} options={RANGE_OPTIONS} value={String(days)} onChange={chooseDays} />
    </div>
  </>;
  return (
    <div className="screen dash">
      <PageHeader title={t('dashboard.title')} tags={tags} actions={actions} />
      <LoadState q={q} area="dashboard" shape="tiles">{({ d }) => <DashboardBody d={d} />}</LoadState>
    </div>
  );
}
