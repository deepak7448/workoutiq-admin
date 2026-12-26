'use client';
/* User details, right column: Activity summary (four totals and the daily workout chart, or its empty state) and
   Recent activity (the latest account events). Totals and a daily count only, never a workout's details (user
   2026-12-25). Both read one activity call. */
import { useMemo } from 'react';
import { t } from '@/shared/copy';
import type { UserActivity } from '@/shared/lib/api/types';
import { fmtWhen } from '@/shared/lib/format';
import { AreaPlot } from '@/shared/ui/AreaChart';
import { Card, StatTile } from '@/shared/ui/Card';
import { FeedList } from '@/shared/ui/FeedList';
import { EmptyState } from '@/shared/ui/States';
import { eventLook, eventWho } from '../lib/events';

function ActivitySummaryCard({ activity }: { activity: UserActivity }) {
  const { totals, points, range } = activity;
  const days = range.days;
  const chartTitle = t('users.chart_title', { days });
  const emptyText = t('users.chart_empty_body', { days });
  return (
    <Card title={t('users.card_summary')} titleId="user-summary-t" icon="activity" tone="violet" lead={t('users.card_summary_lead', { days })}>
      <div className="user-kpis">
        <StatTile inset icon="fitness_center" tone="violet" value={totals.workouts} label={t('users.kpi_workouts')} />
        <StatTile inset icon="calendar_month" tone="accent" value={totals.plans_followed} label={t('users.kpi_plans')} />
        <StatTile inset icon="schedule" tone="green" value={totals.active_days} label={t('users.kpi_active_days')} />
        <StatTile inset icon="bolt" tone="gold" value={totals.minutes} label={t('users.kpi_minutes')} />
      </div>
      <h3 className="h3 user-chart-title">{chartTitle}</h3>
      {totals.workouts === 0
        ? <EmptyState icon="fitness_center" title={t('users.chart_empty_title')} text={emptyText} />
        : <div className="chart tone-violet"><AreaPlot title={chartTitle} emptyText={emptyText} points={points} /></div>}
    </Card>
  );
}

function RecentActivityCard({ recent }: { recent: UserActivity['recent'] }) {
  const feed = useMemo(() => recent.map((e, i) => {
    const look = eventLook(e.action);
    const text = <><b>{t(look.label)}</b><span className="feed-sub">{eventWho(e)} · {fmtWhen(e.when)}</span></>;
    // events have no id; the list is newest first and re-read whole, so position + time is stable enough
    return { id: `${i}-${e.when}`, icon: look.icon, tone: look.tone, text };
  }), [recent]);
  return (
    <Card title={t('users.card_recent')} titleId="user-recent-t" icon="history" lead={t('users.card_recent_lead')}>
      {feed.length ? <FeedList items={feed} label={t('users.card_recent')} /> : <EmptyState icon="history" text={t('users.recent_empty')} />}
    </Card>
  );
}

export function ActivityCards({ activity }: { activity: UserActivity }) {
  return (
    <>
      <ActivitySummaryCard activity={activity} />
      <RecentActivityCard recent={activity.recent} />
    </>
  );
}
