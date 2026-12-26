'use client';
/* A server-search picker (combobox with a list popup, ARIA 1.2): type to search, the server answers up to 25 matches
   (debounced 300 ms, as list searches). Each search is one useQuery entry, so a search left behind by more typing is
   cancelled and its answer ignored. Scrolling to the end of the list (or arrowing past the last option) loads the
   next 25 (user 2026-12-25), so every match can be reached without typing.
   Arrow keys move through the options, Enter picks, Escape closes (and doesn't close a dialog around it). Only a
   picked option reaches onPick: typed text is never a value. */
import { useEffect, useRef, useState, type KeyboardEvent, type UIEvent } from 'react';
import { t, tn } from '@/shared/copy';
import { useDebounced } from '@/shared/hooks/useDebounced';
import { PAGE_SIZE, SEARCH_DEBOUNCE_MS } from '@/shared/hooks/usePages';
import { getApi, type AdminApi } from '@/shared/lib/api';
import { useQuery, type QueryResult } from '@/shared/lib/api/query';
import type { ListQuery, Page } from '@/shared/lib/api/types';
import { Button } from './Button';
import { FieldShell, useFieldIds, type FieldBase } from './Field';
import { Icon } from './Icon';

export interface SearchPickerProps<T> extends FieldBase {
  /** Names this picker's searches in the query cache: one name per source and filter ('pick:exercises'). */
  name: string;
  /** One page of matches (the query carries q, limit and the signal). */
  search: (api: AdminApi, query: ListQuery) => Promise<Page<T>>;
  optionKey: (item: T) => string;
  optionLabel: (item: T) => string;
  onPick: (item: T) => void;
  /** The chosen item's label (a single-choice field). Leave out for an "add" picker: it empties after each pick. */
  value?: string;
  placeholder?: string;
  disabled?: boolean;
}

/** Pixels from the bottom of the list at which the next page starts loading. */
const LOAD_AHEAD_PX = 48;

interface More<T> { key: string; items: T[]; next: string | null; loading: boolean; failed: boolean }

/** The pages after the first one for search `key`: `load(first)` fetches the next page after what is shown. A new
    search (key) drops them and cancels a page still on its way. */
function useMorePages<T>(key: string | null, first: Page<T> | undefined, search: SearchPickerProps<T>['search'], q: string) {
  const [more, setMore] = useState<More<T> | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), [key]);
  const mine = more && more.key === key ? more : null;
  const items = [...(first?.items ?? []), ...(mine?.items ?? [])];
  const next = mine ? mine.next : first?.next_cursor ?? null;
  const load = () => {
    if (!key || !next || mine?.loading) return;
    ctrl.current?.abort();
    const ac = new AbortController();
    ctrl.current = ac;
    const base = mine?.items ?? [];
    setMore({ key, items: base, next, loading: true, failed: false });
    search(getApi(), { q: q || undefined, limit: PAGE_SIZE, cursor: next, signal: ac.signal }).then(
      (page) => { if (!ac.signal.aborted) setMore({ key, items: [...base, ...page.items], next: page.next_cursor, loading: false, failed: false }); },
      () => { if (!ac.signal.aborted) setMore({ key, items: base, next, loading: false, failed: true }); },
    );
  };
  return { items, hasMore: next != null, loading: mine?.loading ?? false, failed: mine?.failed ?? false, load };
}

/** The line under the options: searching, failed, nothing found, loading more, or how many of how many. */
function statusText<T>(res: QueryResult<Page<T>>, shown: number, more: { hasMore: boolean; loading: boolean; failed: boolean }): string {
  if (res.status === 'error' || more.failed) return t('common.picker_error');
  if (res.status === 'loading' || !res.data) return t('common.picker_loading');
  if (!shown) return t('common.picker_empty');
  if (more.loading) return t('common.picker_loading_more');
  if (more.hasMore) return t('common.picker_more', { shown, total: res.data.total });
  return tn('common.results_announce', shown);
}

export function SearchPicker<T>({ name, search, optionKey, optionLabel, onPick, value = '', placeholder, disabled, ...field }: SearchPickerProps<T>) {
  const ids = useFieldIds(field);
  const listId = `${ids.id}-list`;
  // null while not typing: the input then shows `value`
  const [text, setText] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const q = useDebounced((text ?? '').trim(), SEARCH_DEBOUNCE_MS);
  // nothing loads until the popup opens
  const key = open ? `${name}:${q}` : null;
  const res = useQuery(key, (api, signal) => search(api, { q: q || undefined, limit: PAGE_SIZE, signal }));
  const more = useMorePages(key, res.status === 'ok' ? res.data : undefined, search, q);
  const items = res.status === 'ok' ? more.items : [];
  const activeItem = open ? items[active] : undefined;

  const close = () => { setOpen(false); setActive(-1); setText(null); };
  const pick = (item: T) => { onPick(item); close(); };
  const move = (step: 1 | -1) => {
    if (!items.length) return;
    // arrowing down from the last option loads the next page instead of wrapping to the top
    if (step > 0 && active === items.length - 1 && more.hasMore) { more.load(); return; }
    setActive((i) => (i < 0 ? (step > 0 ? 0 : items.length - 1) : (i + step + items.length) % items.length));
  };
  const onScroll = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - LOAD_AHEAD_PX) more.load();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (open) move(e.key === 'ArrowDown' ? 1 : -1);
      else setOpen(true);
      return;
    }
    if (e.key === 'Enter' && activeItem) { e.preventDefault(); pick(activeItem); return; }
    if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); close(); }
  };

  return (
    <FieldShell f={field} ids={ids}>
      <div className="sel-wrap" data-open={open || undefined}>
        <div className="search">
          <Icon name="search" />
          <input
            {...ids.aria}
            className="in"
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            aria-activedescendant={activeItem ? `${listId}-${active}` : undefined}
            autoComplete="off"
            placeholder={placeholder}
            disabled={disabled}
            value={text ?? value}
            onChange={(e) => { setText(e.target.value); setActive(-1); setOpen(true); }}
            onClick={() => setOpen(true)}
            onKeyDown={onKeyDown}
            onBlur={close}
          />
          <Icon name="expand_more" className="sel-chev" />
        </div>
        {open && (
          // mouse down here keeps focus in the input, so a click picks instead of closing the popup first
          <div className="sel-menu" onMouseDown={(e) => e.preventDefault()} onScroll={onScroll}>
            <div role="listbox" id={listId} aria-label={field.label}>
              {items.map((item, i) => (
                <button key={optionKey(item)} id={`${listId}-${i}`} type="button" role="option" tabIndex={-1} aria-selected={i === active}
                  className="sel-opt" data-active={i === active || undefined} onClick={() => pick(item)}>
                  <span>{optionLabel(item)}</span>
                </button>
              ))}
            </div>
            <p className="help sel-note" role="status">{statusText(res, items.length, more)}</p>
            {res.status === 'error' && <Button size="sm" variant="quiet" onClick={res.retry}>{t('common.retry')}</Button>}
            {more.failed && <Button size="sm" variant="quiet" onClick={more.load}>{t('common.retry')}</Button>}
          </div>
        )}
      </div>
    </FieldShell>
  );
}
