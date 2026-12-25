'use client';
/* Under a server-paged table (usePages): "1–25 of 132 · Page 1 of 6" (read out when it changes) and Previous / Next.
   At an end the button is aria-disabled, not removed, so focus never drops to <body>. */
import { t } from '@/shared/copy';
import type { PagerState } from '@/shared/hooks/usePages';
import { Button } from './Button';

export function Pager({ pager }: { pager: PagerState }) {
  if (!pager.total) return null;
  return (
    <nav className="pager" aria-label={t('pagination.label')}>
      <div className="pager-info">
        <span aria-live="polite">{t('pagination.range', { start: pager.start, end: pager.end, total: pager.total })}</span>
        <span className="pager-sep" aria-hidden="true">·</span>
        <span>{t('pagination.page_of', { page: pager.page, pages: pager.pageCount })}</span>
      </div>
      <div className="pager-ctrl">
        <Button variant="quiet" icon="chevron_left" aria-disabled={!pager.hasPrev} onClick={pager.prev}>{t('pagination.prev')}</Button>
        <Button variant="quiet" icon="chevron_right" aria-disabled={!pager.hasNext} onClick={pager.next}>{t('pagination.next')}</Button>
      </div>
    </nav>
  );
}
