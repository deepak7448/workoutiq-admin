'use client';
/* 1 Dashboard (user mockup 2026-12-24): KPI tiles, two charts (lazy), and the four most recent changes with a ↗ link
   to All changes (only with audit.view). "Updated 20:14" beside the title is when this browser last read the data.
   The server says when the numbers are sample data (DashboardData.sample): then one page-level Sample data tag. No
   trends or sparklines on the tiles: the server sends no earlier period to compare. */
import dynamic from 'next/dynamic';
import { useMemo } from 'react';
import { t, type CopyKey } from '@/shared/copy';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useQuery } from '@/shared/lib/api/query';
import type { AuditRow, DashboardData, Kpi } from '@/shared/lib/api/types';
import { fmtClock, fmtDate, fmtNum, fmtWhen } from '@/shared/lib/format';
import { Card, StatTile } from '@/shared/ui/Card';
import { FeedList } from '@/shared/ui/FeedList';
import type { IconName, Tone } from '@/shared/ui/Icon';
import { EmptyState, LoadState, SkeletonCard } from '@/shared/ui/States';
import { SampleTag, Tag, type TagTone } from '@/shared/ui/Tag';
import { useCan } from '@/features/auth/components/Can';
import { auditKind, auditLine, auditWho, type AuditKind } from '../lib/audit';

const DashboardCharts = dynamic(() => import('./DashboardCharts'), {
  ssr: false,
  loading: () => <div className="cols sec" aria-hidden="true"><SkeletonCard /><SkeletonCard /></div>,
});

const KPIS: Record<Kpi['id'], { label: CopyKey; icon: IconName; tone: Tone }> = {
  users: { label: 'dashboard.kpi_users', icon: 'group', tone: 'accent' },
  active_this_week: { label: 'dashboard.kpi_active_this_week', icon: 'calendar_month', tone: 'violet' },
  premium: { label: 'dashboard.kpi_premium', icon: 'crown', tone: 'gold' },
  workouts_this_week: { label: 'dashboard.kpi_workouts_this_week', icon: 'fitness_center', tone: 'accent' },
};

/** Rows shown here so the page fits one screen without scrolling (user 2026-12-24); All changes has the rest. */
const RECENT_SHOWN = 4;
/** Opening a user's page is logged for privacy, but it changes nothing: newer servers leave it out, older ones don't. */
const VIEW_ONLY = 'user.view';

const KIND_TONE: Record<AuditKind, TagTone> = { staff: 'accent', user: 'neutral', config: 'violet', content: 'ok', report: 'warn', anatomy: 'accent' };
const KIND_ICON_TONE: Record<AuditKind, Tone> = { staff: 'accent', user: 'neutral', config: 'violet', content: 'neutral', report: 'gold', anatomy: 'accent' };

/** The audit sentence with its "who" in bold (user mockup 2026-12-24); every line starts with the who. */
function lineWithWho(e: AuditRow) {
  const line = auditLine(e), who = auditWho(e);
  return line.startsWith(who) ? <><b>{who}</b>{line.slice(who.length)}</> : line;
}

function DashboardBody({ d }: { d: DashboardData }) {
  const week = t('dashboard.week_range', { start: fmtDate(d.week.start), end: fmtDate(d.week.end) });
  const canAudit = useCan('audit', 'view');
  const feed = useMemo(() => d.recent.filter((e) => e.action !== VIEW_ONLY).slice(0, RECENT_SHOWN).map((e) => {
    const { kind, icon } = auditKind(e);
    return { id: e.id, icon, tone: KIND_ICON_TONE[kind], text: lineWithWho(e), meta: fmtWhen(e.when), tag: <Tag tone={KIND_TONE[kind]}>{t(`dashboard.audit_kinds.${kind}`)}</Tag> };
  }), [d.recent]);
  return (
    <>
      <div className="tiles">
        {d.kpis.map((k) => (
          <StatTile key={k.id} icon={KPIS[k.id].icon} tone={KPIS[k.id].tone} value={fmtNum(k.value)} label={t(KPIS[k.id].label)} note={k.week ? week : undefined} />
        ))}
      </div>
      <DashboardCharts series={d.series} sample={d.sample} />
      {canAudit && <div className="sec">
        <Card
          className="recent"
          title={t('dashboard.recent_changes_title')}
          icon="history"
          lead={t('dashboard.recent_changes_lead')}
          openHref="/dashboard/audit"
          openLabel={t('dashboard.recent_changes_view_all')}
        >
          {feed.length ? <FeedList items={feed} label={t('dashboard.recent_changes_title')} /> : <EmptyState icon="history" text={t('dashboard.recent_changes_empty')} />}
        </Card>
      </div>}
    </>
  );
}

export function DashboardScreen() {
  // `at`: when this read succeeded (re-reads after a change update it), shown as "Updated 20:14"
  const q = useQuery('dashboard', (api, signal) => api.dashboard.get({ signal }).then((d) => ({ d, at: new Date() })));
  const at = q.data?.at;
  const tags = q.data && <>
    {q.data.d.sample && <SampleTag />}
    {at && <time className="cap" dateTime={at.toISOString()}>{t('dashboard.updated_at', { time: fmtClock(at) })}</time>}
  </>;
  return (
    <div className="screen dash">
      <PageHeader title={t('dashboard.title')} lead={t('dashboard.lead')} tags={tags} />
      <LoadState q={q} area="dashboard" shape="tiles">{({ d }) => <DashboardBody d={d} />}</LoadState>
    </div>
  );
}
