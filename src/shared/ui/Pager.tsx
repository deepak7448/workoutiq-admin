'use client';
/* Under a paged table, one row as the user's reference (2026-12-25): "1–25 of 132" (read out when it changes), then
   "Rows: [25]" when the list lets the reader choose, then ‹ 1 2 … 50 › (the current page aria-current). Keyset lists
   have no numbers, so they say "· Page X of Y" and show only ‹ ›. At an end ‹ / › are aria-disabled, not removed, so
   focus never drops to <body>. */
import { useId, useMemo } from 'react';
import { t } from '@/shared/copy';
import { PAGE_SIZES, type PagerState } from '@/shared/hooks/usePages';
import { IconButton } from './Button';
import { Icon } from './Icon';
import { SelectMenu } from './SelectMenu';

const SIZE_OPTIONS = PAGE_SIZES.map((n) => ({ value: String(n), label: String(n) }));

/** First, last and current ±1 with '…' gaps (1 2 … 12, 1 … 5 6 7 … 12); a gap that would hide a single page shows
    that page instead. */
export function pageNumbers(current: number, total: number): (number | '…')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const shown = [...new Set([1, current - 1, current, current + 1, total])].filter((p) => p >= 1 && p <= total).sort((x, y) => x - y);
  const out: (number | '…')[] = [];
  for (const p of shown) {
    const prev = out.at(-1);
    if (typeof prev === 'number' && p - prev === 2) out.push(p - 1);
    else if (typeof prev === 'number' && p - prev > 2) out.push('…');
    out.push(p);
  }
  return out;
}

function PageNumbers({ page, pageCount, loading, goTo }: { page: number; pageCount: number; loading?: boolean; goTo: (page: number) => void }) {
  const nums = useMemo(() => pageNumbers(page, pageCount), [page, pageCount]);
  return (
    <ul className="pager-nums">
      {nums.map((n, i) => (n === '…'
        ? <li key={`gap-${i}`} className="pager-dots" aria-hidden="true">…</li>
        : (
          <li key={n}>
            <button type="button" className="pager-btn" aria-label={t('pagination.page_n', { page: n })}
              aria-current={n === page ? 'page' : undefined} aria-disabled={loading || undefined}
              onClick={() => { if (!loading && n !== page) goTo(n); }}>{n}</button>
          </li>
        )))}
    </ul>
  );
}

export function Pager({ pager }: { pager: PagerState }) {
  const sizeId = `psize${useId().replace(/:/g, '')}`;
  if (!pager.total) return null;
  const { goTo, setPageSize } = pager;
  return (
    <nav className="pager" aria-label={t('pagination.label')} aria-busy={pager.loading || undefined}>
      <div className="pager-info">
        {pager.loading ? <i className="spin" aria-hidden="true" /> : <Icon name="layers" />}
        <span aria-live="polite">{t('pagination.range', { start: pager.start, end: pager.end, total: pager.total })}</span>
        {!goTo && <>
          <span className="pager-sep" aria-hidden="true">·</span>
          <span>{t('pagination.page_of', { page: pager.page, pages: pager.pageCount })}</span>
        </>}
      </div>
      <div className="pager-ctrl">
        {setPageSize && (
          // the list opens upward when there is no room below (useFloatingMenu), as at the page's foot
          <div className="fld">
            <label htmlFor={sizeId}>{t('pagination.rows_short')}</label>
            <SelectMenu id={sizeId} aria-label={t('pagination.rows_per_page')} placeholder={null} options={SIZE_OPTIONS}
              value={String(pager.pageSize)} onChange={(v) => { if (!pager.loading) setPageSize(Number(v)); }} />
          </div>
        )}
        <div className="pager-pages">
          <IconButton icon="chevron_left" label={t('pagination.prev')} title={t('pagination.prev')} aria-disabled={!pager.hasPrev || pager.loading || undefined} onClick={() => { if (!pager.loading) pager.prev(); }} />
          {goTo && <PageNumbers page={pager.page} pageCount={pager.pageCount} loading={pager.loading} goTo={goTo} />}
          <IconButton icon="chevron_right" label={t('pagination.next')} title={t('pagination.next')} aria-disabled={!pager.hasNext || pager.loading || undefined} onClick={() => { if (!pager.loading) pager.next(); }} />
        </div>
      </div>
    </nav>
  );
}
