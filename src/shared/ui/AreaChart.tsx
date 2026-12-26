'use client';
/* Lightweight SVG area chart for the dashboard (no chart library), as the user's mockup (2026-12-25): the head holds
   the icon, title and lead with `summary` (total and trend) on its right; below it a smooth line with a soft fill, a
   dot per day, and a value bubble only for the hovered day. The plot is role="img" with a full text alternative
   (every point, so screen readers get the numbers). A series of all zeros says so in one calm
   line over its flat baseline (`emptyText`). */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { t } from '@/shared/copy';
import { fmtDate, fmtNum } from '@/shared/lib/format';
import type { SeriesPoint } from '@/shared/types/data';
import { Card } from './Card';
import type { IconName } from './Icon';

// Drawn at the plot's real pixel width (one SVG unit = 1px), so text and dots keep their size on any screen; FALLBACK_W
// until the width is measured. The hover bubble may rise above TOP (the SVG doesn't clip).
const FALLBACK_W = 360, H = 168, LEFT = 36, RIGHT = 12, TOP = 10, BOTTOM = 24;
const BASE = H - BOTTOM;
const BUBBLE_W = 64, BUBBLE_H = 38;
/** At most this many date labels under the plot, so 30 or 90 days don't crowd. */
const MAX_DATE_LABELS = 7;

/** The element's width in px, kept up to date as the layout changes. */
function useWidth(fallback: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(200, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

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

export function AreaChart({ id, title, lead, summary, emptyText, points, srPrefix, icon, tone }: {
  id: string; title: string; lead?: string; summary?: ReactNode; emptyText: string; points: SeriesPoint[]; srPrefix?: string; icon: IconName; tone: 'accent' | 'violet';
}) {
  return (
    <Card className={`chart tone-${tone}`} title={title} titleId={`${id}-t`} icon={icon} tone={tone} lead={lead}
      actions={summary && <div className="chart-sum">{summary}</div>}>
      <AreaPlot title={title} emptyText={emptyText} points={points} srPrefix={srPrefix} />
    </Card>
  );
}

/** The plot alone, for a chart inside another card (User details); wrap it in `.chart.tone-*` for its colours. */
export function AreaPlot({ title, emptyText, points, srPrefix }: { title: string; emptyText: string; points: SeriesPoint[]; srPrefix?: string }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const [box, W] = useWidth(FALLBACK_W);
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
    const labelEvery = Math.ceil(points.length / MAX_DATE_LABELS);
    const alt = [title, srPrefix, allZero && emptyText, points.map((p) => t('dashboard.chart_point_sr', { date: fmtDate(p.date), value: fmtNum(p.value) })).join(', ')].filter(Boolean).join('. ');
    return { ticks, y, xy, line, area, slot, alt, allZero, labelEvery };
  }, [points, title, emptyText, srPrefix, W]);

  return (
    <div className="chart-plot" ref={box}>
    <svg className="chart-svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={g.alt} onPointerLeave={() => setHovered(null)}>
      {g.ticks.map((v) => (
        <g key={v} aria-hidden="true">
          <line className="grid-line" x1={LEFT} x2={W - RIGHT} y1={g.y(v)} y2={g.y(v)} />
          <text className="axis-txt" x={LEFT - 8} y={g.y(v) + 4} textAnchor="end">{fmtNum(v)}</text>
        </g>
      ))}
      <g aria-hidden="true">
        <path className="area" d={g.area} />
        <path className="line" d={g.line} pathLength={1} />
        {g.xy.map(([x, y], i) => (
          <g key={points[i].date}>
            {i % g.labelEvery === 0 && <text className="axis-txt" x={x} y={H - 6} textAnchor="middle">{dayLabel(points[i].date)}</text>}
            {i !== hovered && <circle className="dot" cx={x} cy={y} r={3} />}
            <rect className="hit" x={x - g.slot / 2} y={TOP} width={g.slot} height={BASE - TOP} onPointerEnter={() => setHovered(i)} />
          </g>
        ))}
        {/* between the top and middle grid lines (0, 5, 10), so no line runs through the words */}
        {g.allZero && <text className="chart-empty" x={LEFT + (W - LEFT - RIGHT) / 2} y={TOP + (BASE - TOP) / 4 + 5} textAnchor="middle">{emptyText}</text>}
        {hovered != null && points[hovered] && <Bubble at={g.xy[hovered]} point={points[hovered]} width={W} />}
      </g>
    </svg>
    </div>
  );
}

/** The highlighted point: a ringed dot and a "value / date" bubble above it, kept inside the plot. */
function Bubble({ at: [x, y], point, width }: { at: [number, number]; point: SeriesPoint; width: number }) {
  const bx = Math.min(Math.max(x - BUBBLE_W / 2, LEFT), width - BUBBLE_W);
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
