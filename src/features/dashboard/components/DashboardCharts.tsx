'use client';
/* The two analytics charts (lazy: their own chunk, loaded after the KPI tiles). Shared SVG BarChart with a
   "Show as table" alternative; when the server marks the numbers as sample data, the text alternative says so. */
import { t } from '@/shared/copy';
import type { DashboardData } from '@/shared/lib/api/types';
import { BarChart } from '@/shared/ui/BarChart';

const CHARTS = [
  { id: 'daily_active_users', title: 'dashboard.chart_dau_title', axis: 'dashboard.chart_axis_users' },
  { id: 'workouts_per_day', title: 'dashboard.chart_workouts_title', axis: 'dashboard.chart_axis_workouts' },
] as const;

export default function DashboardCharts({ series, sample }: Pick<DashboardData, 'series' | 'sample'>) {
  return (
    <div className="cols sec">
      {CHARTS.map((c) => (
        <BarChart
          key={c.id}
          id={`chart-${c.id}`}
          title={t(c.title)}
          axisLabel={t(c.axis)}
          srPrefix={sample ? t('common.sample_tag_sr') : undefined}
          points={series.find((s) => s.id === c.id)?.points ?? []}
        />
      ))}
    </div>
  );
}
