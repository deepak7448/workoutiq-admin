'use client';
/* Under a paged list: "{n} of {total} loaded" and Load more while the server has more (usePages). */
import { t } from '@/shared/copy';
import type { Pages } from '@/shared/hooks/usePages';
import { Button } from './Button';

export function LoadMore<T>({ pages }: { pages: Pages<T> }) {
  if (!pages.hasMore) return null;
  return (
    <div className="load-more">
      <span className="muted" aria-live="polite">{t('pagination.loaded', { n: pages.items.length, total: pages.total })}</span>
      <Button icon="expand_more" {...pages.act.buttonProps} onClick={() => void pages.loadMore()}>{t('pagination.load_more')}</Button>
      {pages.act.statusSlot}
    </div>
  );
}
