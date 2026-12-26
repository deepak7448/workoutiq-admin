'use client';
/* The two analytics charts (lazy: their own chunk, loaded after the KPI tiles). Shared SVG AreaChart with a
   Chart | Table switch, the range's total and its trend on top; when the server marks the numbers as sample data,
   the text alternative says so. */
import { t } from '@/shared/copy';
import type { DashboardData, DashboardSeries } from '@/shared/lib/api/types';
import { AreaChart } from '@/shared/ui/AreaChart';
import { CountUp } from '@/shared/ui/Card';
import { Trend } from '@/shared/ui/Trend';

const CHARTS = [
  { id: 'daily_active_users', title: 'dashboard.chart_dau_title', lead: 'dashboard.chart_dau_lead', empty: 'dashboard.chart_dau_empty', icon: 'group', tone: 'accent' },
  { id: 'workouts_per_day', title: 'dashboard.chart_workouts_title', lead: 'dashboard.chart_workouts_lead', empty: 'dashboard.chart_workouts_empty', icon: 'fitness_center', tone: 'violet' },
] as const;

function Total({ series, days }: { series: DashboardSeries; days: number }) {
  return (
    <>
      <span className="sr-only">{t('dashboard.chart_total_sr')}</span>
      <CountUp value={series.total} className="big" />
      {series.change_pct != null && <Trend pct={series.change_pct} note={t('dashboard.trend_note', { days })} />}
    </>
  );
}

export default function DashboardCharts({ series, sample, days }: Pick<DashboardData, 'series' | 'sample'> & { days: number }) {
  return (
    <>
      {CHARTS.map((c) => {
        const s = series.find((x) => x.id === c.id);
        return (
          <AreaChart
            key={c.id}
            id={`chart-${c.id}`}
            title={t(c.title)}
            lead={t(c.lead, { days })}
            summary={s && <Total series={s} days={days} />}
            emptyText={t(c.empty, { days })}
            icon={c.icon}
            tone={c.tone}
            srPrefix={sample ? t('common.sample_tag_sr') : undefined}
            points={s?.points ?? []}
          />
        );
      })}
    </>
  );
}
