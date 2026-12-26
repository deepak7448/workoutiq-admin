/* Server-paged tables (usePages + Pager + DataTable server mode, API.md §19 "Lists"): 25 rows a page, Previous /
   Next through the cursors seen, sort and filters on the server (back to page 1 when they change), a refused cursor
   restarts at page 1, and the search is debounced. */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ExercisesScreen } from '@/features/exercises/components/ExercisesScreen';
import { t } from '@/shared/copy';
import { usePages } from '@/shared/hooks/usePages';
import { getApi } from '@/shared/lib/api';
import { ApiError } from '@/shared/lib/api/errors';
import type { ListQuery, Page } from '@/shared/lib/api/types';
import { DataTable } from '@/shared/ui/DataTable';
import { Pager } from '@/shared/ui/Pager';
import { SearchField } from '@/shared/ui/SearchField';
import { LoadState } from '@/shared/ui/States';
import { EXERCISES } from './fake-api/data';
import { devSignInAs } from './fake-api/server';
import { nav } from './helpers/next';
import { rangeText } from './helpers/pages';
import { renderScreen } from './helpers/people';
import { choose } from './helpers/choose';

const N = EXERCISES.length;
const byName = [...EXERCISES].map((e) => e.name).sort(new Intl.Collator('en', { numeric: true, sensitivity: 'base' }).compare);
const prevBtn = () => screen.getByRole('button', { name: t('pagination.prev') });
const nextBtn = () => screen.getByRole('button', { name: t('pagination.next') });
const firstRowName = () => within(screen.getByRole('table', { name: t('exercises.title') })).getAllByRole('rowheader')[0].textContent;

function showExercises() {
  devSignInAs('admin');
  nav.path = '/exercises';
  renderScreen(<ExercisesScreen />);
}

describe('server-paged table (Exercises)', () => {
  it('shows 25 rows, "1–25 of N", and pages with Next / Previous (disabled at the ends)', async () => {
    const user = userEvent.setup();
    showExercises();
    expect(await screen.findByText(rangeText(N))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('pagination.page_n', { page: 1 }) })).toHaveAttribute('aria-current', 'page');
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(26); // header + 25
    expect(prevBtn()).toHaveAttribute('aria-disabled', 'true');
    await user.click(nextBtn());
    expect(await screen.findByText(rangeText(N, 2))).toBeInTheDocument();
    expect(firstRowName()).toBe(byName[25]);
    expect(nextBtn()).toHaveFocus(); // the page stays on screen while the next loads, so focus is kept
    await user.click(prevBtn());
    expect(await screen.findByText(rangeText(N))).toBeInTheDocument();
    expect(firstRowName()).toBe(byName[0]);
    // the range is a live region: screen readers hear the new page
    expect(screen.getByText(rangeText(N))).toHaveAttribute('aria-live', 'polite');
  });

  it('a header click sorts on the server (aria-sort follows) and goes back to page 1', async () => {
    const user = userEvent.setup();
    showExercises();
    await screen.findByText(rangeText(N));
    await user.click(nextBtn());
    await screen.findByText(rangeText(N, 2));
    const nameHead = screen.getByRole('columnheader', { name: new RegExp(t('exercises.col_name')) });
    expect(nameHead).toHaveAttribute('aria-sort', 'ascending');
    await user.click(within(nameHead).getByRole('button'));
    await waitFor(() => expect(firstRowName()).toBe(byName.at(-1)));
    expect(nameHead).toHaveAttribute('aria-sort', 'descending');
    expect(screen.getByText(rangeText(N))).toBeInTheDocument();
    // columns the server can't sort have no sort button
    expect(within(screen.getByRole('columnheader', { name: t('exercises.col_equipment') })).queryByRole('button')).toBeNull();
  });

  it('a filter change goes back to page 1 with the new total', async () => {
    const user = userEvent.setup();
    showExercises();
    await screen.findByText(rangeText(N));
    await user.click(nextBtn());
    await screen.findByText(rangeText(N, 2));
    await choose(user, screen.getByRole('combobox', { name: t('exercises.filter_difficulty') }), 'Beginner');
    const n = EXERCISES.filter((e) => e.difficulty === 'beginner').length;
    expect(await screen.findByText(rangeText(n))).toBeInTheDocument();
    expect(prevBtn()).toHaveAttribute('aria-disabled', 'true');
  });
});

/** A bare table over a fake list of 60 rows, so the test controls what the "server" answers. */
type Row = { id: string };
function Bare({ load }: { load: (o: ListQuery<object, 'id'>) => Promise<Page<Row>> }) {
  const [text, setText] = useState('');
  const list = usePages('bare', (_api, o) => load(o), {}, { search: text });
  return (
    <>
      <SearchField id="bare-q" label="Search" value={text} onChange={setText} />
      <LoadState q={list.query} area="users">{(page) => (
        <>
          <DataTable label="Bare" rows={page.items} rowKey={(r) => r.id} columns={[{ id: 'id', header: 'Id', rowHeader: true, cell: (r) => r.id }]}
            server={{ sort: list.sort, onSort: list.sortBy, busy: list.busy }} />
          <Pager pager={list.pager} />
        </>
      )}</LoadState>
    </>
  );
}
const ROWS = Array.from({ length: 60 }, (_, i) => ({ id: `r${String(i).padStart(2, '0')}` }));
const pageAt = (start: number): Page<Row> => ({ items: ROWS.slice(start, start + 25), next_cursor: start + 25 < 60 ? String(start + 25) : null, total: 60 });

describe('usePages', () => {
  it('a cursor the server refuses (422 on cursor) restarts at page 1', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    const load = vi.fn(async (o: ListQuery<object, 'id'>) => {
      if (o.cursor) throw new ApiError('validation', { fields: { cursor: { key: 'errors.field_invalid' } } });
      return pageAt(0);
    });
    renderScreen(<Bare load={load} />);
    expect(await screen.findByText(rangeText(60))).toBeInTheDocument();
    await user.click(nextBtn());
    await waitFor(() => expect(load).toHaveBeenCalledWith(expect.objectContaining({ cursor: '25' })));
    expect(await screen.findByText(rangeText(60))).toBeInTheDocument();
    expect(prevBtn()).toHaveAttribute('aria-disabled', 'true');
  });

  it('the search is debounced: one request for the typed text, sent with limit 25', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    const load = vi.fn(async (o: ListQuery<object, 'id'>) => pageAt(Number(o.cursor ?? 0)));
    renderScreen(<Bare load={load} />);
    await screen.findByText(rangeText(60));
    await user.type(screen.getByLabelText('Search'), 'abc');
    await waitFor(() => expect(load).toHaveBeenCalledWith(expect.objectContaining({ q: 'abc', limit: 25, cursor: null })));
    const qs = load.mock.calls.map(([o]) => o.q);
    expect(qs).not.toContain('a');
    expect(qs).not.toContain('ab');
  });
});

describe('the list contract (as the server, API.md §19)', () => {
  const refused = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => ({ kind: e.kind, fields: Object.keys(e.fields ?? {}) }));
  it('a cursor is only good for its own query; unknown sort / order are 422 on that field; total counts every match', async () => {
    devSignInAs('admin');
    const api = getApi();
    const first = await api.exercises.list({ sort: 'name', order: 'asc' });
    expect(first.items).toHaveLength(25);
    expect(first.total).toBe(N);
    const second = await api.exercises.list({ sort: 'name', order: 'asc', cursor: first.next_cursor, limit: 10 }); // limit may change
    expect(second.items[0].name).toBe(byName[25]);
    expect(await refused(api.exercises.list({ sort: 'name', order: 'desc', cursor: first.next_cursor }))).toEqual({ kind: 'validation', fields: ['cursor'] });
    expect(await refused(api.exercises.list({ q: 'press', cursor: first.next_cursor }))).toEqual({ kind: 'validation', fields: ['cursor'] });
    expect(await refused(api.exercises.list({ sort: 'equipment' as never }))).toEqual({ kind: 'validation', fields: ['sort'] });
    expect(await refused(api.users.list({ order: 'up' as never }))).toEqual({ kind: 'validation', fields: ['order'] });
  });
});
