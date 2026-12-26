'use client';
/* Search everything from the top bar (API.md §19 "Top bar"): the button, or ⌘K / Ctrl+K anywhere, opens a dialog
   with one combobox. From 2 characters the server answers (debounced; a search left behind by more typing is
   cancelled) with up to 5 hits per type, only from the lists the role may view, grouped by type. ↑ ↓ move through
   the hits (aria-activedescendant), Enter or a click opens the hit's page, Escape closes. */
import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { t, tk, tn } from '@/shared/copy';
import { useDebounced } from '@/shared/hooks/useDebounced';
import { SEARCH_DEBOUNCE_MS } from '@/shared/hooks/usePages';
import { useQuery } from '@/shared/lib/api/query';
import type { SearchHit, SearchType } from '@/shared/lib/api/types';
import { useGuardedNavigate } from '@/shared/store/navGuard';
import { Dialog } from '@/shared/ui/Dialog';
import { Icon } from '@/shared/ui/Icon';

const MIN_Q = 2;
const MAX_Q = 80;
/** Group order and where each type opens; group names are the nav's. */
const TYPES: { type: SearchType; nav: string; path: (id: string) => string }[] = [
  { type: 'exercise', nav: 'exercises', path: (id) => `/exercises/${id}` },
  { type: 'program', nav: 'programs', path: (id) => `/programs/${id}` },
  { type: 'food', nav: 'nutrition', path: (id) => `/nutrition/${id}` },
  { type: 'muscle', nav: 'muscles', path: (id) => `/muscles/${id}` },
  { type: 'user', nav: 'users', path: (id) => `/users/${encodeURIComponent(id)}` },
];
const PATH = new Map(TYPES.map((x) => [x.type, x.path]));
const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);

function SearchDialog({ onClose }: { onClose: () => void }) {
  const go = useGuardedNavigate();
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const q = useDebounced(text.trim(), SEARCH_DEBOUNCE_MS);
  const res = useQuery(q.length >= MIN_Q ? `search:${q}` : null, (api, signal) => api.search(q, { signal }));
  const hits = useMemo(() => (q.length >= MIN_Q && res.data) || [], [q, res.data]);
  // the hits in group order: one index for the keyboard, the same order on screen
  const groups = useMemo(() => {
    const filled = TYPES.map((x) => ({ ...x, hits: hits.filter((h) => h.type === x.type), first: 0 })).filter((g) => g.hits.length);
    filled.forEach((g, n) => { g.first = n ? filled[n - 1].first + filled[n - 1].hits.length : 0; });
    return filled;
  }, [hits]);
  const ordered = useMemo(() => groups.flatMap((g) => g.hits), [groups]);
  const at = Math.min(active, ordered.length - 1);
  const optionId = (i: number) => `gs-opt-${i}`;

  const open = (h: SearchHit) => { onClose(); go(PATH.get(h.type)!(h.id)); };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!ordered.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (Math.min(i, ordered.length - 1) + (e.key === 'ArrowDown' ? 1 : -1) + ordered.length) % ordered.length);
    } else if (e.key === 'Enter') { e.preventDefault(); open(ordered[at]); }
  };

  let status: string;
  if (q.length < MIN_Q) status = t('top_bar.search_hint');
  else if (res.status === 'error') status = t('common.picker_error');
  else if (!res.data) status = t('common.picker_loading');
  else status = ordered.length ? tn('common.results_announce', ordered.length) : t('common.picker_empty');

  return (
    <Dialog open title={t('top_bar.search_title')} onClose={onClose} initialFocus="#gs-input">
      <div className="search gsearch-field">
        <Icon name="search" />
        <input id="gs-input" className="in" type="text" role="combobox" aria-label={t('top_bar.search_label')} aria-autocomplete="list"
          aria-expanded={ordered.length > 0} aria-controls="gs-list" aria-activedescendant={ordered.length ? optionId(at) : undefined}
          autoComplete="off" maxLength={MAX_Q} placeholder={t('top_bar.search_placeholder')} value={text}
          onChange={(e) => { setText(e.target.value); setActive(0); }} onKeyDown={onKeyDown} />
      </div>
      <div id="gs-list" role="listbox" aria-label={t('top_bar.search_results')} className="gsearch-list">
        {groups.map((g) => (
          <div key={g.type} role="group" aria-labelledby={`gs-g-${g.type}`}>
            <p id={`gs-g-${g.type}`} className="sel-grp-lbl" role="presentation">{tk(`nav.${g.nav}`)}</p>
            {g.hits.map((h, n) => {
              const mine = g.first + n;
              return (
                // mouse down keeps focus in the input, so the click opens the hit
                <div key={`${h.type}:${h.id}`} id={optionId(mine)} role="option" aria-selected={mine === at} className="sel-opt gsearch-opt"
                  data-active={mine === at || undefined} onMouseDown={(e) => e.preventDefault()} onClick={() => open(h)} onMouseMove={() => setActive(mine)}>
                  <span>{h.title}</span>
                  {h.subtitle && <span className="muted">{h.subtitle}</span>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p className="help" role="status">{status}</p>
    </Dialog>
  );
}

export function GlobalSearch() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'k' || !(e.metaKey || e.ctrlKey) || e.altKey) return;
      e.preventDefault();
      // not over another dialog: that one owns the keyboard until it closes
      if (!document.querySelector('[aria-modal="true"]')) setOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const keys = isMac() ? '⌘K' : 'Ctrl K';
  return (
    <>
      <button type="button" className="gsearch-btn" aria-haspopup="dialog" aria-keyshortcuts="Meta+K Control+K" onClick={() => setOpen(true)}>
        <Icon name="search" />
        <span className="gsearch-ph">{t('top_bar.search_placeholder')}</span>
        <kbd aria-hidden="true">{keys}</kbd>
      </button>
      {open && <SearchDialog onClose={() => setOpen(false)} />}
    </>
  );
}
