'use client';
/* Dense admin table (rounded container, hairline rows, sticky header). Sortable columns (a button in the header,
   aria-sort on the th), pagination for long lists, and in-place loading / empty / error states.
   Sorting and paging are memoised on their inputs; rows are keyed by rowKey. */
import { useMemo, useState, type ReactNode } from 'react';
import { t, tn } from '@/shared/copy';
import { Icon } from './Icon';
import { Pagination } from './Pagination';

export interface Column<R> {
  id: string;
  header: string;
  cell: (row: R) => ReactNode;
  /** Makes the column sortable. */
  sortValue?: (row: R) => string | number;
  num?: boolean;
  /** The row's name cell: rendered as <th scope="row">. */
  rowHeader?: boolean;
  wrap?: boolean;
  /** Keep the cell on one line (dates, sizes). */
  nowrap?: boolean;
}
export type SortDir = 'ascending' | 'descending';

export interface DataTableProps<R> {
  rows: R[];
  columns: Column<R>[];
  rowKey: (row: R) => string;
  /** Accessible name of the table. */
  label: string;
  caption?: ReactNode;
  pageSize?: number;
  initialSort?: { id: string; dir: SortDir };
  /** Shown instead of the table when rows is empty. */
  empty?: ReactNode;
  loading?: boolean;
  error?: ReactNode;
  selectedKey?: string | null;
  /** Total before filtering, for "Showing {n} of {total}". */
  total?: number;
  /** Hide the "{n} rows" line when the card head already states the count. */
  hideCount?: boolean;
  /** Mouse shortcut: a click anywhere on the row (outside its controls) runs this. Not focusable itself (no nested
      interactive content): the row must also have a button doing the same thing for keyboard and AT users. */
  onRowClick?: (row: R) => void;
}

const INTERACTIVE = 'a, button, input, select, textarea, label, summary, [role="button"], [tabindex]';

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

function sortRows<R>(rows: R[], col: Column<R> | undefined, dir: SortDir): R[] {
  if (!col?.sortValue) return rows;
  const get = col.sortValue;
  const keyed = rows.map((r) => [get(r), r] as const);
  keyed.sort((a, b) => {
    const c = typeof a[0] === 'number' && typeof b[0] === 'number' ? a[0] - b[0] : collator.compare(String(a[0]), String(b[0]));
    return dir === 'ascending' ? c : -c;
  });
  return keyed.map((k) => k[1]);
}

export function DataTable<R>({ rows, columns, rowKey, label, caption, pageSize = 25, initialSort, empty, loading, error, selectedKey, total, hideCount, onRowClick }: DataTableProps<R>) {
  const [sort, setSort] = useState(initialSort ?? null);
  const [page, setPage] = useState(1);
  const sorted = useMemo(() => (sort ? sortRows(rows, columns.find((c) => c.id === sort.id), sort.dir) : rows), [rows, columns, sort]);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const cur = Math.min(page, pages);
  const shown = useMemo(() => sorted.slice((cur - 1) * pageSize, cur * pageSize), [sorted, cur, pageSize]);

  if (error) return <>{error}</>;
  if (!loading && !rows.length && empty) return <>{empty}</>;

  const toggle = (id: string) => {
    setSort((s) => (s?.id === id ? { id, dir: s.dir === 'ascending' ? 'descending' : 'ascending' } : { id, dir: 'ascending' }));
    setPage(1);
  };
  const n = rows.length;
  return (
    <div>
      {!loading && !hideCount && (
        <p className="count">{total != null && total !== n ? t('common.showing_filtered', { n, total }) : tn('common.rows_count', n)}</p>
      )}
      <div className="tbl-wrap">
        <table className="tbl" aria-label={label} aria-busy={loading || undefined}>
          {caption && <caption>{caption}</caption>}
          <thead>
            <tr>
              {columns.map((c) => {
                const active = sort?.id === c.id;
                return (
                  <th key={c.id} scope="col" className={c.num ? 'num th-num' : undefined} aria-sort={c.sortValue ? (active ? sort.dir : 'none') : undefined}>
                    {c.sortValue ? (
                      <button type="button" className="sort-btn" onClick={() => toggle(c.id)}>
                        {c.header}
                        <Icon name={active ? (sort.dir === 'ascending' ? 'arrow_upward' : 'arrow_downward') : 'unfold_more'} size="sm" />
                      </button>
                    ) : c.header}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: 6 }, (_, i) => (
                <tr key={i} aria-hidden="true">{columns.map((c) => <td key={c.id}><i className="sk sk-line" /></td>)}</tr>
              ))
              : shown.map((r) => {
                const k = rowKey(r);
                return (
                  <tr key={k} className={[selectedKey === k ? 'sel' : '', onRowClick ? 'row-click' : ''].filter(Boolean).join(' ') || undefined}
                    aria-selected={selectedKey != null ? selectedKey === k : undefined}
                    onClick={onRowClick ? (e) => {
                      const hit = (e.target as Element).closest(INTERACTIVE);
                      if (!hit || !e.currentTarget.contains(hit)) onRowClick(r);
                    } : undefined}>
                    {columns.map((c) => {
                      const cls = [c.num ? 'num' : '', c.wrap ? 'wrap' : '', c.nowrap ? 'nowrap' : ''].filter(Boolean).join(' ') || undefined;
                      return c.rowHeader ? <th key={c.id} scope="row" className={cls}>{c.cell(r)}</th> : <td key={c.id} className={cls}>{c.cell(r)}</td>;
                    })}
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      {!loading && pages > 1 && <Pagination page={cur} pages={pages} total={sorted.length} pageSize={pageSize} onPage={setPage} />}
    </div>
  );
}
