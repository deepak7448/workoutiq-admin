/* The shared server-search picker: combobox + listbox ARIA, debounced search of 25, "keep typing" when the server has
   more, keyboard (arrows, Enter, Escape), empty / error states, and a search left behind is cancelled. */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { t, tn } from '@/shared/copy';
import { Providers } from '@/shared/layout/Providers';
import type { AdminApi } from '@/shared/lib/api';
import type { ListQuery, Page } from '@/shared/lib/api/types';
import type { AdminExercise } from '@/shared/types/admin';
import { SearchPicker } from '@/shared/ui/SearchPicker';
import { setMode } from './fake-api/connection';
import { devSignInAs } from './fake-api/server';
import { getDb } from './fake-api/store';

const searchExercises = (api: AdminApi, o: ListQuery) => api.exercises.list(o);

function showPicker(onPick = vi.fn(), search: (api: AdminApi, o: ListQuery) => Promise<Page<AdminExercise>> = searchExercises, name = 'test:exercises') {
  devSignInAs('admin');
  render(
    <Providers>
      <SearchPicker<AdminExercise> id="pk" name={name} label="Exercise" search={search} optionKey={(e) => e.id} optionLabel={(e) => e.name} onPick={onPick} />
    </Providers>,
  );
  return { box: screen.getByRole('combobox', { name: 'Exercise' }), onPick };
}

describe('SearchPicker', () => {
  it('opens on click with the first 25 and says to keep typing; typing narrows on the server', async () => {
    const user = userEvent.setup();
    const { box } = showPicker();
    expect(box).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).toBeNull(); // nothing loads until it opens
    // a decorative chevron at the end, as the select's (turned by CSS while open)
    expect(box.parentElement!.querySelector('.sel-chev')).toHaveAttribute('aria-hidden', 'true');
    await user.click(box);
    expect(box).toHaveAttribute('aria-expanded', 'true');
    const list = screen.getByRole('listbox', { name: 'Exercise' });
    expect(box).toHaveAttribute('aria-controls', list.id);
    const total = getDb().exercises.length;
    expect(await screen.findByText(t('common.picker_more', { shown: 25, total }))).toBeInTheDocument();
    expect(within(list).getAllByRole('option')).toHaveLength(25);
    await user.type(box, 'flat bench');
    expect(await within(list).findByRole('option', { name: 'Flat bench press' })).toBeInTheDocument();
    const n = within(list).getAllByRole('option').length;
    expect(screen.getByRole('status')).toHaveTextContent(tn('common.results_announce', n));
  });

  it('scrolling to the end of the list loads the next 25 (user 2026-12-25), then the next, until all are shown', async () => {
    const user = userEvent.setup();
    const { box } = showPicker();
    await user.click(box);
    const list = screen.getByRole('listbox', { name: 'Exercise' });
    const total = getDb().exercises.length;
    await screen.findByText(t('common.picker_more', { shown: 25, total }));
    fireEvent.scroll(list.closest('.sel-menu')!);
    await waitFor(() => expect(within(list).getAllByRole('option')).toHaveLength(Math.min(50, total)));
    if (total > 50) expect(screen.getByRole('status')).toHaveTextContent(t('common.picker_more', { shown: 50, total }));
    const names = within(list).getAllByRole('option').map((o) => o.textContent);
    expect(new Set(names).size).toBe(names.length); // no repeats across pages
  });

  it('arrowing down past the last option loads more instead of wrapping to the top', async () => {
    const user = userEvent.setup();
    const { box } = showPicker();
    await user.click(box);
    const list = screen.getByRole('listbox', { name: 'Exercise' });
    await waitFor(() => expect(within(list).getAllByRole('option')).toHaveLength(25));
    await user.keyboard('{ArrowUp}'); // to the last option
    expect(box).toHaveAttribute('aria-activedescendant', within(list).getAllByRole('option')[24].id);
    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(within(list).getAllByRole('option').length).toBeGreaterThan(25));
  });

  it('keyboard: arrows move the active option (aria-activedescendant), Enter picks and empties the field', async () => {
    const user = userEvent.setup();
    const { box, onPick } = showPicker();
    await user.type(box, 'flat bench press');
    const option = await screen.findByRole('option', { name: 'Flat bench press' });
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1));
    await user.keyboard('{ArrowDown}');
    expect(box).toHaveAttribute('aria-activedescendant', option.id);
    expect(option).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Enter}');
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'flat_bench_press' }));
    expect(box).toHaveValue('');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('Escape closes the list and stops there (a dialog around it stays open); no match says so', async () => {
    const user = userEvent.setup();
    const outerEscape = vi.fn();
    devSignInAs('admin');
    render(
      <Providers>
        {/* a dialog closes on Escape like this */}
        <div onKeyDown={(e) => { if (e.key === 'Escape') outerEscape(); }}>
          <SearchPicker<AdminExercise> id="pk" name="test:exercises" label="Exercise" search={searchExercises} optionKey={(e) => e.id} optionLabel={(e) => e.name} onPick={vi.fn()} />
        </div>
      </Providers>,
    );
    await user.type(screen.getByRole('combobox', { name: 'Exercise' }), 'zzzz');
    expect(await screen.findByText(t('common.picker_empty'))).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(outerEscape).not.toHaveBeenCalled();
    await user.keyboard('{Escape}'); // closed: Escape goes on to the dialog
    expect(outerEscape).toHaveBeenCalledTimes(1);
  });

  it('a failed search says so with Retry', async () => {
    const user = userEvent.setup();
    const { box } = showPicker();
    setMode('offline');
    await user.click(box);
    expect(await screen.findByText(t('common.picker_error'))).toBeInTheDocument();
    setMode('normal');
    await user.click(screen.getByRole('button', { name: t('common.retry') }));
    expect(await screen.findByText(t('common.picker_more', { shown: 25, total: getDb().exercises.length }))).toBeInTheDocument();
  });

  it('searches once per pause in typing, and cancels a search left behind', async () => {
    const user = userEvent.setup();
    const signals = new Map<string, AbortSignal>();
    const search = vi.fn((_api: AdminApi, o: ListQuery) => {
      signals.set(o.q ?? '', o.signal as AbortSignal);
      // the first (empty) search never answers, so it is still running when the next one starts
      return o.q ? Promise.resolve({ items: [], next_cursor: null, total: 0 }) : new Promise<Page<AdminExercise>>(() => undefined);
    });
    const { box } = showPicker(vi.fn(), search, 'test:stale');
    await user.click(box);
    await waitFor(() => expect(signals.has('')).toBe(true));
    await user.type(box, 'squat');
    await screen.findByText(t('common.picker_empty'));
    expect(search.mock.calls.map(([, o]) => o.q ?? '')).toEqual(['', 'squat']);
    expect(search.mock.calls[1][1].limit).toBe(25);
    expect(signals.get('')?.aborted).toBe(true);
  });
});
