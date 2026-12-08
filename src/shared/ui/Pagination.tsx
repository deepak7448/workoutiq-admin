'use client';
import { t } from '@/shared/copy';
import { IconButton } from './Button';

/** "1–25 of 77" with previous / next. At a limit the button is aria-disabled and ignores clicks: it stays focusable,
    so focus never drops to <body> when the last page is reached with the keyboard (WCAG 2.4.3). */
export function Pagination({ page, pages, total, pageSize, onPage }: { page: number; pages: number; total: number; pageSize: number; onPage: (p: number) => void }) {
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);
  return (
    <nav className="pager" aria-label={t('pagination.label')}>
      <span aria-live="polite">{t('pagination.range', { start, end, total })}</span>
      <div className="row-x">
        <span>{t('pagination.page_of', { page, pages })}</span>
        <IconButton icon="chevron_left" label={t('pagination.prev')} aria-disabled={page <= 1 || undefined} onClick={() => { if (page > 1) onPage(page - 1); }} />
        <IconButton icon="chevron_right" label={t('pagination.next')} aria-disabled={page >= pages || undefined} onClick={() => { if (page < pages) onPage(page + 1); }} />
      </div>
    </nav>
  );
}
