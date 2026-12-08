'use client';
/* Lightweight SVG bar chart for the dashboard (no chart library). The figure is role="img" with a full text
   alternative (every point), and a "Show as table" toggle gives the same data as a real table. Bars are neutral
   (--text-2): the accent is for actions, not data. Whole-number ticks: top, half, 0. */
import { useState } from 'react';
import { t } from '@/shared/copy';
import { fmtDate } from '@/shared/lib/format';
import type { SeriesPoint } from '@/shared/types/data';
import { Button } from './Button';
import { CardTitle } from './Card';
import { DataTable } from './DataTable';

const W = 640, H = 200, LEFT = 32, BOTTOM = 24, TOP = 18;

export function BarChart({ id, title, axisLabel, points, srPrefix }: { id: string; title: string; axisLabel: string; points: SeriesPoint[]; srPrefix?: string }) {
  const [asTable, setAsTable] = useState(false);
  const max = Math.max(0, ...points.map((p) => p.value));
  const top = Math.max(10, Math.ceil(max / 10) * 10);
  const n = Math.max(1, points.length);
  const slot = (W - LEFT) / n;
  const bw = Math.max(4, slot * 0.62);
  const y = (v: number) => TOP + (H - TOP - BOTTOM) * (1 - v / top);
  const alt = [title, srPrefix, points.map((p) => t('dashboard.chart_point_sr', { date: fmtDate(p.date), value: p.value })).join(', ')].filter(Boolean).join('. ');
  return (
    <section className="card chart" aria-labelledby={`${id}-t`}>
      <div className="card-head">
        <CardTitle id={`${id}-t`}>{title}</CardTitle>
        <Button size="sm" icon={asTable ? 'bar_chart' : 'table'} onClick={() => setAsTable((v) => !v)}>
          {t(asTable ? 'dashboard.chart_chart_toggle' : 'dashboard.chart_table_toggle')}
        </Button>
      </div>
      {asTable ? (
        <DataTable
          label={title}
          rows={points}
          rowKey={(p) => p.date}
          pageSize={31}
          columns={[
            { id: 'date', header: t('dashboard.chart_axis_date'), cell: (p) => fmtDate(p.date), rowHeader: true },
            { id: 'value', header: axisLabel, cell: (p) => p.value, num: true },
          ]}
        />
      ) : (
        <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={alt}>
          {[top, top / 2, 0].map((v) => (
            <g key={v} aria-hidden="true">
              <line className="grid-line" x1={LEFT} x2={W} y1={y(v)} y2={y(v)} />
              <text className="axis-txt" x={LEFT - 6} y={y(v) + 4} textAnchor="end">{v}</text>
            </g>
          ))}
          {points.map((p, i) => {
            const x = LEFT + i * slot + (slot - bw) / 2;
            const delay = `${Math.min(i, 20) * 32}ms`;
            return (
              <g key={p.date} className="bar-g" aria-hidden="true">
                <rect className="bar" style={{ animationDelay: delay }} x={x} y={y(p.value)} width={bw} height={Math.max(0, H - BOTTOM - y(p.value))} rx={5} />
                <text className="val-txt" style={{ animationDelay: delay }} x={x + bw / 2} y={y(p.value) - 5} textAnchor="middle">{p.value}</text>
                {i % 2 === 0 && <text className="axis-txt" x={x + bw / 2} y={H - 6} textAnchor="middle">{fmtDate(p.date).split(' ').slice(0, 2).join(' ')}</text>}
              </g>
            );
          })}
        </svg>
      )}
    </section>
  );
}
