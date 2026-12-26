'use client';
/* Dense admin table (rounded container, hairline rows, sticky header). Sortable columns (a button in the header,
   aria-sort on the th), pagination for long lists, and in-place loading / empty / error states.
   With `selection` each row starts with a checkbox (named after the row) and the header's selects every row shown
   (mixed when some are).
   Two modes:
   - client (bounded local data: the manifest, groups): sorts by sortValue and pages here, memoised on the inputs;
   - server (`server`, a usePages list): rows are the page as given, a header click asks the server to sort, and the
     Pager under the table pages. Rows are keyed by rowKey. */
import { useMemo, useState, type ReactNode } from 'react';
import { t, tn, type CopyKey } from '@/shared/copy';
import type { SortState } from '@/shared/hooks/usePages';
import type { SortOrder } from '@/shared/lib/api/types';
import { Icon } from './Icon';
import { Pager } from './Pager';

export interface Column<R> {
  id: string;
  header: string;
  cell: (row: R) => ReactNode;
  /** Client mode: makes the column sortable. */
  sortValue?: (row: R) => string | number;
  /** Server mode: the column's id is one of the list's server sort keys. */
  sortable?: boolean;
  num?: boolean;
  /** The row's name cell: rendered as <th scope="row">. */
  rowHeader?: boolean;
  wrap?: boolean;
  /** Keep the cell on one line (dates, sizes). */
  nowrap?: boolean;
  /** Secondary text (an email next to the name): the muted colour. */
  muted?: boolean;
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
  /** The count line's copy key ({n}, with a _one form); default "{n} rows". */
  countKey?: CopyKey;
  /** Hide the "{n} rows" line when the card head already states the count. */
  hideCount?: boolean;
  /** Mouse shortcut: a click anywhere on the row (outside its controls) runs this. Not focusable itself (no nested
      interactive content): the row must also have a button doing the same thing for keyboard and AT users. */
  onRowClick?: (row: R) => void;
  /** Server mode (see the top). */
  server?: { sort?: SortState; onSort: (s: SortState) => void; busy?: boolean };
  selection?: Selection<R>;
}

export interface Selection<R> {
  selected: ReadonlySet<string>;
  onChange: (next: Set<string>) => void;
  /** Each row checkbox's name ("Select Ab wheel rollout"). */
  rowLabel: (row: R) => string;
  /** The header checkbox's name ("Select all on this page"). */
  allLabel: string;
}

/** The header checkbox: all, none or some (mixed) of the rows shown. */
function SelectAll<R>({ rows, rowKey, selection }: { rows: R[]; rowKey: (r: R) => string; selection: Selection<R> }) {
  const n = rows.filter((r) => selection.selected.has(rowKey(r))).length;
  const all = n > 0 && n === rows.length;
  return (
    <label className="ck tbl-ck">
      <input type="checkbox" checked={all} ref={(el) => { if (el) el.indeterminate = n > 0 && !all; }}
        onChange={() => selection.onChange(new Set(all ? [] : rows.map(rowKey)))} />
      <span className="sr-only">{selection.allLabel}</span>
    </label>
  );
}

function SelectRow<R>({ row, k, selection }: { row: R; k: string; selection: Selection<R> }) {
  const on = selection.selected.has(k);
  const toggle = () => {
    const next = new Set(selection.selected);
    if (on) next.delete(k); else next.add(k);
    selection.onChange(next);
  };
  return (
    <label className="ck tbl-ck">
      <input type="checkbox" checked={on} onChange={toggle} />
      <span className="sr-only">{selection.rowLabel(row)}</span>
    </label>
  );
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

const DIR: Record<SortOrder, SortDir> = { asc: 'ascending', desc: 'descending' };

export function DataTable<R>({ rows, columns, rowKey, label, caption, pageSize = 25, initialSort, empty, loading, error, selectedKey, total, countKey = 'common.rows_count', hideCount, onRowClick, server, selection }: DataTableProps<R>) {
  const [localSort, setLocalSort] = useState(initialSort ?? null);
  const [page, setPage] = useState(1);
  const sorted = useMemo(() => (!server && localSort ? sortRows(rows, columns.find((c) => c.id === localSort.id), localSort.dir) : rows), [server, rows, columns, localSort]);
  const pages = server ? 1 : Math.max(1, Math.ceil(sorted.length / pageSize));
  const cur = Math.min(page, pages);
  const shown = useMemo(() => (server ? sorted : sorted.slice((cur - 1) * pageSize, cur * pageSize)), [server, sorted, cur, pageSize]);

  if (error) return <>{error}</>;
  if (!loading && !rows.length && empty) return <>{empty}</>;

  const sort = server ? (server.sort ? { id: server.sort.sort, dir: DIR[server.sort.order] } : null) : localSort;
  const canSort = (c: Column<R>) => (server ? Boolean(c.sortable) : Boolean(c.sortValue));
  const toggle = (id: string) => {
    if (server) {
      server.onSort({ sort: id, order: sort?.id === id && sort.dir === 'ascending' ? 'desc' : 'asc' });
      return;
    }
    setLocalSort((s) => (s?.id === id ? { id, dir: s.dir === 'ascending' ? 'descending' : 'ascending' } : { id, dir: 'ascending' }));
    setPage(1);
  };
  const n = rows.length;
  return (
    <div>
      {!loading && !hideCount && !server && (
        <p className="count">{total != null && total !== n ? t('common.showing_filtered', { n, total }) : tn(countKey, n)}</p>
      )}
      <div className="tbl-wrap">
        <table className="tbl" aria-label={label} aria-busy={loading || server?.busy || undefined}>
          {caption && <caption>{caption}</caption>}
          <thead>
            <tr>
              {selection && <th scope="col" className="th-ck"><SelectAll rows={shown} rowKey={rowKey} selection={selection} /></th>}
              {columns.map((c) => {
                const active = sort?.id === c.id;
                return (
                  <th key={c.id} scope="col" className={c.num ? 'num th-num' : undefined} aria-sort={canSort(c) ? (active ? sort.dir : 'none') : undefined}>
                    {canSort(c) ? (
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
                <tr key={i} aria-hidden="true">{selection && <td />}{columns.map((c) => <td key={c.id}><i className="sk sk-line" /></td>)}</tr>
              ))
              : shown.map((r) => {
                const k = rowKey(r);
                return (
                  <tr key={k} className={[selectedKey === k || selection?.selected.has(k) ? 'sel' : '', onRowClick ? 'row-click' : ''].filter(Boolean).join(' ') || undefined}
                    aria-selected={selectedKey != null ? selectedKey === k : undefined}
                    onClick={onRowClick ? (e) => {
                      // selecting text (to copy an email) is not a click on the row
                      if (window.getSelection()?.toString()) return;
                      const hit = (e.target as Element).closest(INTERACTIVE);
                      if (!hit || !e.currentTarget.contains(hit)) onRowClick(r);
                    } : undefined}>
                    {selection && <td className="td-ck"><SelectRow row={r} k={k} selection={selection} /></td>}
                    {columns.map((c) => {
                      const cls = [c.num ? 'num' : '', c.wrap ? 'wrap' : '', c.nowrap ? 'nowrap' : '', c.muted ? 'muted' : ''].filter(Boolean).join(' ') || undefined;
                      return c.rowHeader ? <th key={c.id} scope="row" className={cls}>{c.cell(r)}</th> : <td key={c.id} className={cls}>{c.cell(r)}</td>;
                    })}
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      {!loading && pages > 1 && <Pager pager={{
        total: sorted.length, start: (cur - 1) * pageSize + 1, end: Math.min(sorted.length, cur * pageSize), page: cur, pageCount: pages,
        hasPrev: cur > 1, hasNext: cur < pages, prev: () => setPage(Math.max(1, cur - 1)), next: () => setPage(Math.min(pages, cur + 1)), goTo: setPage,
      }} />}
    </div>
  );
}
