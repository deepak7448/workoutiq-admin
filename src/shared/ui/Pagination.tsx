'use client';
import { useMemo, useState } from 'react';
import { t } from '@/shared/copy';
import { IconButton } from './Button';

/** Build a compact page list with `'...'` gaps, e.g. `[1, '...', 4, 5, 6, '...', 12]`. */
function pageNumbers(current: number, total: number): (number | '...')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const out: (number | '...')[] = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) out.push('...');
  for (let p = left; p <= right; p++) out.push(p);
  if (right < total - 1) out.push('...');
  out.push(total);
  return out;
}

/** Reusable pagination state hook for any list, grid, or table. */
export function usePagination<T>(items: readonly T[], initialSize = 10) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialSize);
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const cur = Math.min(page, pages);
  const slice = useMemo(() => items.slice((cur - 1) * pageSize, cur * pageSize), [items, cur, pageSize]);
  return {
    page: cur,
    pages,
    total,
    pageSize,
    items: slice,
    setPage,
    setPageSize: (size: number) => { setPageSize(size); setPage(1); },
  };
}

export interface PaginationProps {
  page: number;
  pages: number;
  total: number;
  pageSize: number;
  onPage: (p: number) => void;
  /** Optional per-page options (e.g. [10, 25, 50]). Shown when `onPageSizeChange` is also provided. */
  pageSizeOptions?: number[];
  onPageSizeChange?: (size: number) => void;
}

/** Reusable pagination bar: range summary, numbered page buttons with ellipsis, and prev/next controls.
    At a limit the prev/next button is aria-disabled and ignores clicks so focus never drops to <body> (WCAG 2.4.3). */
export function Pagination({ page, pages, total, pageSize, onPage, pageSizeOptions, onPageSizeChange }: PaginationProps) {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);
  const nums = useMemo(() => pageNumbers(page, pages), [page, pages]);

  return (
    <nav className="pager" aria-label={t('pagination.label')}>
      <div className="pager-info">
        <span aria-live="polite">{t('pagination.range', { start, end, total })}</span>
        <span className="pager-sep" aria-hidden="true">·</span>
        <span>{t('pagination.page_of', { page, pages })}</span>
      </div>
      <div className="pager-ctrl">
        {pageSizeOptions && onPageSizeChange && (
          <select
            className="in pager-size"
            aria-label="Rows per page"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
          >
            {pageSizeOptions.map((n) => (
              <option key={n} value={n}>{n} / page</option>
            ))}
          </select>
        )}
        <IconButton
          icon="chevron_left"
          label={t('pagination.prev')}
          aria-disabled={page <= 1 || undefined}
          onClick={() => { if (page > 1) onPage(page - 1); }}
        />
        <div className="pager-nums">
          {nums.map((n, idx) => (n === '...' ? (
            <span key={`gap-${idx}`} className="pager-dots" aria-hidden="true">…</span>
          ) : (
            <button
              key={n}
              type="button"
              className="pager-btn"
              aria-current={n === page ? 'page' : undefined}
              onClick={() => { if (n !== page) onPage(n); }}
            >
              {n}
            </button>
          )))}
        </div>
        <IconButton
          icon="chevron_right"
          label={t('pagination.next')}
          aria-disabled={page >= pages || undefined}
          onClick={() => { if (page < pages) onPage(page + 1); }}
        />
      </div>
    </nav>
  );
}
