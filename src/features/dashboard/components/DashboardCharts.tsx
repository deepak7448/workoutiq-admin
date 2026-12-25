'use client';
/* The two analytics charts (lazy: their own chunk, loaded after the KPI tiles). Shared SVG AreaChart with a
   Chart | Table switch; when the server marks the numbers as sample data, the text alternative says so. */
import { t } from '@/shared/copy';
import type { DashboardData } from '@/shared/lib/api/types';
import { AreaChart } from '@/shared/ui/AreaChart';

const CHARTS = [
  { id: 'daily_active_users', title: 'dashboard.chart_dau_title', axis: 'dashboard.chart_axis_users', empty: 'dashboard.chart_dau_empty', icon: 'group', tone: 'accent' },
  { id: 'workouts_per_day', title: 'dashboard.chart_workouts_title', axis: 'dashboard.chart_axis_workouts', empty: 'dashboard.chart_workouts_empty', icon: 'fitness_center', tone: 'violet' },
] as const;

export default function DashboardCharts({ series, sample }: Pick<DashboardData, 'series' | 'sample'>) {
  return (
    <div className="cols sec">
      {CHARTS.map((c) => (
        <AreaChart
          key={c.id}
          id={`chart-${c.id}`}
          title={t(c.title)}
          axisLabel={t(c.axis)}
          emptyText={t(c.empty)}
          icon={c.icon}
          tone={c.tone}
          srPrefix={sample ? t('common.sample_tag_sr') : undefined}
          points={series.find((s) => s.id === c.id)?.points ?? []}
        />
      ))}
    </div>
  );
}
