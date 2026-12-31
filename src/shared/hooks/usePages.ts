'use client';
/* A server-paged table (API.md §19 "Lists", user 2026-12-25): the server searches, filters, sorts and sends a page
   (25 rows by default; 15 / 25 / 50 / 100 to choose). Two kinds of list:
   - `numbered` (the catalogue's offset lists): any page opens directly with `page=`, so the pager shows 1 2 3 … 50;
   - keyset (users, audit, reports, subscriptions): the server has no "previous" cursor, so the table keeps the
     cursors of the pages it has seen and the pager shows Previous / Next with "Page X of Y".
   - New filters, search, sort or rows per page start again at page 1 (a cursor is only good for the query it came
     from); so does a cursor the server refuses (422 on `cursor`).
   - Each page is one useQuery entry: cancelled when left, stale answers ignored, re-read after a save.
   - While the next page loads, the current one stays on screen (no skeleton flash; focus stays on the pager). */
import { useState } from 'react';
import type { AdminApi } from '@/shared/lib/api';
import { useQuery, type QueryResult } from '@/shared/lib/api/query';
import type { ListQuery, Page, SortOrder } from '@/shared/lib/api/types';
import { useDebounced } from './useDebounced';

export const PAGE_SIZE = 25;
export const PAGE_SIZES = [15, 25, 50, 100] as const;
export const SEARCH_DEBOUNCE_MS = 300;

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
  /** Numbered lists only: open any page. */
  goTo?: (page: number) => void;
  /** Rows per page, when the reader may choose it. */
  pageSize?: number;
  setPageSize?: (size: number) => void;
  /** True while a new page or query is loading over the current rows. */
  loading?: boolean;
}

type Load<P, F, S extends string> = (api: AdminApi, query: ListQuery<F, S>) => Promise<P>;

const isCursorRefused = (q: QueryResult<unknown>) => q.error?.kind === 'validation' && q.error.fields?.cursor != null;

/** `name` keys the cache (one per list); `filters` are the server's exact-value filters ('' = any); `search` is the
    raw text of the search field (debounced here); `initialSort` is the list's default; `numbered` for offset lists. */
export function usePages<P extends Page<unknown>, F, S extends string = never>(
  name: string,
  load: Load<P, F, S>,
  filters: F,
  { search = '', initialSort, numbered = false, fresh = false }: { search?: string; initialSort?: SortState<S>; numbered?: boolean; fresh?: boolean } = {},
) {
  const q = useDebounced(search.trim(), SEARCH_DEBOUNCE_MS);
  const [sort, setSort] = useState(initialSort);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const params = { filters, q: q || undefined, sort: sort?.sort, order: sort?.order, limit };
  const paramsKey = JSON.stringify(params);

  // Where we are, reset whenever the query itself changes. Keyset: cursors[i] loads page i (page 0 has none).
  // Numbered: the page index alone.
  const [seen, setSeen] = useState({ key: paramsKey, cursors: [null] as (string | null)[], index: 0 });
  const at = seen.key === paramsKey ? seen : { key: paramsKey, cursors: [null], index: 0 };
  if (seen.key !== paramsKey) setSeen(at);
  const index = numbered ? at.index : at.cursors.length - 1;
  const cursor = numbered ? null : at.cursors[index];
  const where = numbered ? { page: index + 1 } : { cursor };

  const query = useQuery(`${name}:${paramsKey}:${numbered ? index : cursor ?? ''}`, (api, signal) => load(api, { ...params, ...where, signal }), { fresh });
  if (isCursorRefused(query) && index > 0) setSeen({ key: paramsKey, cursors: [null], index: 0 });

  // the last page shown, kept on screen while the next one loads
  const [shown, setShown] = useState<{ data: P; index: number; limit: number }>();
  if (query.status === 'ok' && query.data !== undefined && query.data !== shown?.data) setShown({ data: query.data, index, limit });
  const view = query.status === 'ok' && query.data !== undefined ? { data: query.data, index, limit } : shown;
  const waiting = query.status === 'loading' && view !== undefined;

  const total = view?.data.total ?? 0;
  const start = (view?.index ?? 0) * (view?.limit ?? limit) + 1;
  const pageCount = Math.max(1, Math.ceil(total / limit));
  const nextCursor = waiting ? null : view?.data.next_cursor ?? null;
  const goTo = (page: number) => {
    if (page >= 1 && page <= pageCount) setSeen({ key: paramsKey, cursors: [null], index: page - 1 });
  };
  const pager: PagerState = {
    total,
    start,
    end: start + (view?.data.items.length ?? 0) - 1,
    page: (view?.index ?? 0) + 1,
    pageCount,
    hasPrev: index > 0,
    hasNext: nextCursor != null,
    prev: () => {
      if (numbered) goTo(index);
      else if (index > 0) setSeen({ ...at, cursors: at.cursors.slice(0, -1) });
    },
    next: () => {
      if (numbered) goTo(index + 2);
      else if (nextCursor) setSeen({ ...at, cursors: [...at.cursors, nextCursor] });
    },
    goTo: numbered ? goTo : undefined,
    pageSize: limit,
    setPageSize: setLimit,
    loading: waiting,
  };

  return {
    /** For LoadState: the page on screen (status ok while the next one loads). */
    query: waiting && view ? { ...query, status: 'ok' as const, data: view.data, refreshing: true } : query,
    pager,
    /** The next page (or a new query) is loading over the rows shown. */
    busy: waiting,
    sort,
    /** What the list asks the server for now (an export of the same rows). */
    params,
    // the table's sortable column ids are this list's sort keys
    sortBy: (s: SortState) => setSort(s as SortState<S>),
  };
}

export type Pages = ReturnType<typeof usePages>;
