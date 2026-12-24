'use client';
/* Every paged list ({items, next_cursor, total}: users, audit, reports, subscribers) shows its first page from the
   screen's query and appends the next pages here. A new first page (a re-read after a save, other filters) starts
   over. Loading more is an action (useAction): busy button, one error toast on offline / server, cancelled on leave. */
import { useCallback, useState } from 'react';
import { t } from '@/shared/copy';
import type { Page } from '@/shared/lib/api/types';
import { useAction } from './useAction';

interface Loaded<T> { first: Page<T>; items: T[]; next: string | null; total: number }
const start = <T,>(first: Page<T>): Loaded<T> => ({ first, items: first.items, next: first.next_cursor, total: first.total });

export function usePages<T>(first: Page<T>, more: (cursor: string, signal: AbortSignal) => Promise<Page<T>>) {
  const [loaded, setLoaded] = useState(() => start(first));
  // derived reset (React's "adjust state when a prop changes" pattern)
  if (loaded.first !== first) setLoaded(start(first));
  const act = useAction('load-more');
  const { next } = loaded;
  const loadMore = useCallback(async () => {
    if (!next) return;
    const r = await act.run((signal) => more(next, signal), { kind: 'action', label: t('pagination.load_more'), busy: t('pagination.loading_more') });
    if (!r.ok) return;
    setLoaded((cur) => (cur.first === first && cur.next === next
      ? { first, items: [...cur.items, ...r.data.items], next: r.data.next_cursor, total: r.data.total }
      : cur));
  }, [act, first, more, next]);
  return { items: loaded.items, total: loaded.total, hasMore: next != null, loadMore, act };
}

export type Pages<T> = ReturnType<typeof usePages<T>>;
