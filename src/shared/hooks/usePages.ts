'use client';
/* A server-paged table (API.md §19 "Lists", user 2026-12-25): the server searches, filters, sorts and sends 25 rows
   a page. The server has no "previous" cursor, so the table keeps the cursors of the pages it has seen.
   - New filters, search or sort start again at page 1 (a cursor is only good for the query it came from); so does
     a cursor the server refuses (422 on `cursor`).
   - Each page is one useQuery entry: cancelled when left, stale answers ignored, re-read after a save.
   - While the next page loads, the current one stays on screen (no skeleton flash; focus stays on Next). */
import { useState } from 'react';
import type { AdminApi } from '@/shared/lib/api';
import { useQuery, type QueryResult } from '@/shared/lib/api/query';
import type { ListQuery, Page, SortOrder } from '@/shared/lib/api/types';
import { useDebounced } from './useDebounced';

export const PAGE_SIZE = 25;
const SEARCH_DEBOUNCE_MS = 300;

export interface SortState<S extends string = string> { sort: S; order: SortOrder }

/** What the pager under the table shows and does. */
export interface PagerState {
  /** Every row matching the filters. */
  total: number;
  /** 1-based rows shown, for "1–25 of 132". */
  start: number;
  end: number;
  page: number;
  pageCount: number;
  hasPrev: boolean;
  hasNext: boolean;
  prev: () => void;
  next: () => void;
}

type Load<P, F, S extends string> = (api: AdminApi, query: ListQuery<F, S>) => Promise<P>;

const isCursorRefused = (q: QueryResult<unknown>) => q.error?.kind === 'validation' && q.error.fields?.cursor != null;

/** `name` keys the cache (one per list); `filters` are the server's exact-value filters ('' = any); `search` is the
    raw text of the search field (debounced here); `initialSort` is the list's default. */
export function usePages<P extends Page<unknown>, F, S extends string = never>(
  name: string,
  load: Load<P, F, S>,
  filters: F,
  { search = '', initialSort }: { search?: string; initialSort?: SortState<S> } = {},
) {
  const q = useDebounced(search.trim(), SEARCH_DEBOUNCE_MS);
  const [sort, setSort] = useState(initialSort);
  const params = { filters, q: q || undefined, sort: sort?.sort, order: sort?.order };
  const paramsKey = JSON.stringify(params);

  // cursors[i] loads page i (page 0 has none); reset whenever the query itself changes
  const [seen, setSeen] = useState({ key: paramsKey, cursors: [null] as (string | null)[] });
  const cursors = seen.key === paramsKey ? seen.cursors : [null];
  if (seen.key !== paramsKey) setSeen({ key: paramsKey, cursors });
  const index = cursors.length - 1;
  const cursor = cursors[index];

  const query = useQuery(`${name}:${paramsKey}:${cursor ?? ''}`, (api, signal) => load(api, { ...params, cursor, limit: PAGE_SIZE, signal }));
  if (isCursorRefused(query) && index > 0) setSeen({ key: paramsKey, cursors: [null] });

  // the last page shown, kept on screen while the next one loads
  const [shown, setShown] = useState<{ data: P; index: number }>();
  if (query.status === 'ok' && query.data !== undefined && query.data !== shown?.data) setShown({ data: query.data, index });
  const view = query.status === 'ok' && query.data !== undefined ? { data: query.data, index } : shown;
  const waiting = query.status === 'loading' && view !== undefined;

  const total = view?.data.total ?? 0;
  const start = (view?.index ?? 0) * PAGE_SIZE + 1;
  const nextCursor = waiting ? null : view?.data.next_cursor ?? null;
  const pager: PagerState = {
    total,
    start,
    end: start + (view?.data.items.length ?? 0) - 1,
    page: (view?.index ?? 0) + 1,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    hasPrev: index > 0,
    hasNext: nextCursor != null,
    prev: () => { if (index > 0) setSeen({ key: paramsKey, cursors: cursors.slice(0, -1) }); },
    next: () => { if (nextCursor) setSeen({ key: paramsKey, cursors: [...cursors, nextCursor] }); },
  };

  return {
    /** For LoadState: the page on screen (status ok while the next one loads). */
    query: waiting && view ? { ...query, status: 'ok' as const, data: view.data, refreshing: true } : query,
    pager,
    /** The next page (or a new query) is loading over the rows shown. */
    busy: waiting,
    sort,
    // the table's sortable column ids are this list's sort keys
    sortBy: (s: SortState) => setSort(s as SortState<S>),
  };
}

export type Pages = ReturnType<typeof usePages>;
