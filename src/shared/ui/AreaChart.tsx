'use client';
/* Lightweight SVG area chart for the dashboard (no chart library), as the user's mockup (2026-12-24): a smooth line
   with a soft fill under it, a dot per day, and a bubble with the value and date of the latest day (or the hovered
   one). The plot is role="img" with a full text alternative (every point); the Chart | Table tabs show the same
   data as a real table. A series of all zeros says so in one calm line over its flat baseline (`emptyText`). */
import { useMemo, useState } from 'react';
import { t } from '@/shared/copy';
import { fmtDate, fmtNum } from '@/shared/lib/format';
import type { SeriesPoint } from '@/shared/types/data';
import { Card } from './Card';
import { DataTable } from './DataTable';
import type { IconName } from './Icon';
import { TabPanel, Tabs } from './Tabs';

// Wide and short so the dashboard fits one screen (user 2026-12-24); TOP leaves room for the value bubble.
const W = 760, H = 184, LEFT = 44, RIGHT = 22, TOP = 34, BOTTOM = 28;
const BASE = H - BOTTOM;
const BUBBLE_W = 64, BUBBLE_H = 38;

const VIEWS = [
  { value: 'chart', label: t('dashboard.chart_tab_chart') },
  { value: 'table', label: t('dashboard.chart_tab_table') },
];

/** Five whole-number ticks from 0 (steps 1, 2, 5, 10, 20, 25, 50, 100 …). An all-zero series gets 0, 5, 10, so
    its flat line still sits on a real axis. */
export function axisTicks(max: number): number[] {
  if (max <= 0) return [0, 5, 10];
  for (let mag = 1; ; mag *= 10) {
    for (const m of [1, 2, 2.5, 5]) {
      const step = m * mag;
      if (Number.isInteger(step) && step * 4 >= max) return [0, 1, 2, 3, 4].map((i) => i * step);
    }
  }
}

/** A smooth line: each segment is a cubic with flat handles at its ends, so it never overshoots a real value. */
function linePath(xy: [number, number][]): string {
  return xy.map(([x, y], i) => {
    if (i === 0) return `M${x},${y}`;
    const [px, py] = xy[i - 1];
    const mx = (px + x) / 2;
    return `C${mx},${py} ${mx},${y} ${x},${y}`;
  }).join(' ');
}

/** "11 Dec 2026" -> "11 Dec" */
const dayLabel = (date: string) => fmtDate(date).split(' ').slice(0, 2).join(' ');

export function AreaChart({ id, title, axisLabel, emptyText, points, srPrefix, icon, tone }: {
  id: string; title: string; axisLabel: string; emptyText: string; points: SeriesPoint[]; srPrefix?: string; icon: IconName; tone: 'accent' | 'violet';
}) {
  const [view, setView] = useState('chart');
  return (
    <Card className={`chart tone-${tone}`} title={title} titleId={`${id}-t`} icon={icon} tone={tone}
      actions={<Tabs label={t('dashboard.chart_view_label', { title })} idPrefix={id} value={view} onChange={setView} tabs={VIEWS} />}>
      <TabPanel idPrefix={id} value={view}>
        {view === 'table' ? (
          <DataTable
            label={title}
            rows={points}
            rowKey={(p) => p.date}
            pageSize={31}
            columns={[
              { id: 'date', header: t('dashboard.chart_axis_date'), cell: (p) => fmtDate(p.date), rowHeader: true },
              { id: 'value', header: axisLabel, cell: (p) => fmtNum(p.value), num: true },
            ]}
          />
        ) : <Plot id={id} title={title} emptyText={emptyText} points={points} srPrefix={srPrefix} />}
      </TabPanel>
    </Card>
  );
}

function Plot({ id, title, emptyText, points, srPrefix }: { id: string; title: string; emptyText: string; points: SeriesPoint[]; srPrefix?: string }) {
  const [hovered, setHovered] = useState<number | null>(null);
  // geometry depends on the points only, so hovering just moves the bubble
  const g = useMemo(() => {
    const max = Math.max(0, ...points.map((p) => p.value));
    const ticks = axisTicks(max);
    const top = ticks[ticks.length - 1];
    const plotW = W - LEFT - RIGHT;
    const slot = points.length > 1 ? plotW / (points.length - 1) : plotW;
    const x = (i: number) => LEFT + (points.length > 1 ? i * slot : plotW / 2);
    const y = (v: number) => TOP + (BASE - TOP) * (1 - v / top);
    const xy = points.map((p, i): [number, number] => [x(i), y(p.value)]);
    const line = linePath(xy);
    const area = xy.length ? `${line} L${xy[xy.length - 1][0]},${BASE} L${xy[0][0]},${BASE} Z` : '';
    const allZero = points.length > 0 && max === 0;
    const alt = [title, srPrefix, allZero && emptyText, points.map((p) => t('dashboard.chart_point_sr', { date: fmtDate(p.date), value: fmtNum(p.value) })).join(', ')].filter(Boolean).join('. ');
    return { ticks, y, xy, line, area, slot, alt, allZero };
  }, [points, title, emptyText, srPrefix]);

  const active = hovered ?? points.length - 1;
  return (
    <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={g.alt} onPointerLeave={() => setHovered(null)}>
      <defs>
        <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="fill-top" />
          <stop offset="1" className="fill-bottom" />
        </linearGradient>
      </defs>
      {g.ticks.map((v) => (
        <g key={v} aria-hidden="true">
          <line className="grid-line" x1={LEFT} x2={W - RIGHT} y1={g.y(v)} y2={g.y(v)} />
          <text className="axis-txt" x={LEFT - 8} y={g.y(v) + 4} textAnchor="end">{fmtNum(v)}</text>
        </g>
      ))}
      <g aria-hidden="true">
        <path className="area" d={g.area} fill={`url(#${id}-fill)`} />
        <path className="line" d={g.line} pathLength={1} />
        {g.xy.map(([x, y], i) => (
          <g key={points[i].date}>
            {i % 2 === 0 && <text className="axis-txt" x={x} y={H - 6} textAnchor="middle">{dayLabel(points[i].date)}</text>}
            {i !== active && <circle className="dot" cx={x} cy={y} r={3} />}
            <rect className="hit" x={x - g.slot / 2} y={TOP} width={g.slot} height={BASE - TOP} onPointerEnter={() => setHovered(i)} />
          </g>
        ))}
        {/* between the top and middle grid lines (0, 5, 10), so no line runs through the words */}
        {g.allZero && <text className="chart-empty" x={LEFT + (W - LEFT - RIGHT) / 2} y={TOP + (BASE - TOP) / 4 + 5} textAnchor="middle">{emptyText}</text>}
        {points[active] && <Bubble at={g.xy[active]} point={points[active]} />}
      </g>
    </svg>
  );
}

/** The highlighted point: a ringed dot and a "value / date" bubble above it, kept inside the plot. */
function Bubble({ at: [x, y], point }: { at: [number, number]; point: SeriesPoint }) {
  const bx = Math.min(Math.max(x - BUBBLE_W / 2, LEFT), W - BUBBLE_W);
  const by = y - BUBBLE_H - 10;
  return (
    <g className="bubble">
      <circle className="dot-ring" cx={x} cy={y} r={8} />
      <circle className="dot-on" cx={x} cy={y} r={4.5} />
      <rect x={bx} y={by} width={BUBBLE_W} height={BUBBLE_H} rx={8} />
      <text className="bubble-val" x={bx + BUBBLE_W / 2} y={by + 17} textAnchor="middle">{fmtNum(point.value)}</text>
      <text className="bubble-date" x={bx + BUBBLE_W / 2} y={by + 31} textAnchor="middle">{dayLabel(point.date)}</text>
    </g>
  );
}
