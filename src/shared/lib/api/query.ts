'use client';
/* A small query cache for screens: useQuery(key, fetcher) -> { status, data, error, slow, retry }.
   Behaviour (PLAN.md v0.8 states, as in the prototypes):
   - first load shows a skeleton; past 10 s "Still loading" (slow) and a Retry;
   - a failed load shows the error state (offline / server copy) with Retry; Retry runs again in the current mode;
   - switching the connection mode restarts loads that are still running or failed; loaded data stays;
   - after any change to the store (a save elsewhere) loaded queries re-read at once and keep showing the old data
     until then (no skeleton flash). A failed re-read keeps the old data. */
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { ApiError } from './errors';
import { getEpoch, runUnsimulated, SLOW_LINE_AFTER_MS, subscribeConnection } from './connection';
import { subscribeChanges } from './changes';
import { onSessionEnd } from './sessionEnd';
import { getApi, type AdminApi } from './index';

export type QueryStatus = 'loading' | 'ok' | 'error';
export interface QueryState<T> {
  status: QueryStatus;
  data: T | undefined;
  error: ApiError | undefined;
  /** Loading for longer than slow_line_after_ms. */
  slow: boolean;
  /** Re-reading after a change, with the old data still shown. */
  refreshing: boolean;
}
export interface QueryResult<T> extends QueryState<T> { retry: () => void }

type Fetcher<T> = (api: AdminApi, signal: AbortSignal) => Promise<T>;
interface Entry<T = unknown> {
  state: QueryState<T>;
  epoch: number;
  fetcher: Fetcher<T>;
  ctrl: AbortController | null;
  slowTimer: ReturnType<typeof setTimeout> | null;
  listeners: Set<() => void>;
}

const cache = new Map<string, Entry>();
const INITIAL: QueryState<never> = { status: 'loading', data: undefined, error: undefined, slow: false, refreshing: false };

function set<T>(e: Entry<T>, patch: Partial<QueryState<T>>) {
  e.state = { ...e.state, ...patch };
  e.listeners.forEach((l) => l());
}

function toApiError(err: unknown): ApiError {
  return err instanceof ApiError ? err : new ApiError('server', { details: { cause: String(err) } });
}

function start<T>(key: string, e: Entry<T>, background = false) {
  e.ctrl?.abort();
  if (e.slowTimer) clearTimeout(e.slowTimer);
  const ctrl = new AbortController();
  e.ctrl = ctrl;
  e.epoch = getEpoch();
  if (background) set(e, { refreshing: true });
  else {
    set(e, { status: 'loading', error: undefined, slow: false, refreshing: false });
    e.slowTimer = setTimeout(() => { if (e.ctrl === ctrl && e.state.status === 'loading') set(e, { slow: true }); }, SLOW_LINE_AFTER_MS);
  }
  const run = () => e.fetcher(getApi(), ctrl.signal);
  const p = background ? runUnsimulated(run) : run();
  p.then(
    (data) => { if (e.ctrl === ctrl) { e.ctrl = null; set(e, { status: 'ok', data, error: undefined, slow: false, refreshing: false }); } },
    (err) => {
      if (e.ctrl !== ctrl) return;
      e.ctrl = null;
      const ae = toApiError(err);
      if (ae.kind === 'cancelled') return;
      if (background && e.state.data !== undefined) set(e, { refreshing: false });
      else set(e, { status: 'error', error: ae, slow: false, refreshing: false });
    },
  ).finally(() => { if (e.slowTimer && e.ctrl === null) clearTimeout(e.slowTimer); });
  void key;
}

function entry<T>(key: string, fetcher: Fetcher<T>): Entry<T> {
  let e = cache.get(key) as Entry<T> | undefined;
  if (!e) {
    e = { state: INITIAL, epoch: -1, fetcher, ctrl: null, slowTimer: null, listeners: new Set() };
    cache.set(key, e as Entry);
  }
  e.fetcher = fetcher;
  return e;
}

/** Re-read loaded queries after a store change (only those on screen; others re-read when next opened). */
let wired = false;
function wire() {
  if (wired || typeof window === 'undefined') return;
  wired = true;
  subscribeChanges(() => {
    for (const [key, e] of cache) {
      if (e.listeners.size && e.state.status === 'ok') start(key, e, true);
      else if (!e.listeners.size) cache.delete(key);
    }
  });
  subscribeConnection(() => {
    for (const [key, e] of cache) if (e.listeners.size && e.state.status !== 'ok') start(key, e);
  });
}

/** `key` names the data (include ids: `exercise:${id}`). `null` key = don't load yet. */
export function useQuery<T>(key: string | null, fetcher: Fetcher<T>): QueryResult<T> {
  wire();
  const fref = useRef(fetcher);
  useEffect(() => { fref.current = fetcher; });
  const stable = useCallback<Fetcher<T>>((api, signal) => fref.current(api, signal), []);

  const subscribe = useCallback((l: () => void) => {
    if (!key) return () => undefined;
    const e = entry(key, stable);
    e.listeners.add(l);
    if (e.state.status !== 'ok' && (e.ctrl === null || e.epoch !== getEpoch())) start(key, e);
    return () => {
      e.listeners.delete(l);
      if (!e.listeners.size && e.state.status !== 'ok') { e.ctrl?.abort(); e.ctrl = null; cache.delete(key); }
    };
  }, [key, stable]);
  const snap = useCallback(() => (key ? entry(key, stable).state : INITIAL) as QueryState<T>, [key, stable]);
  const state = useSyncExternalStore(subscribe, snap, () => INITIAL as QueryState<T>);
  const retry = useCallback(() => { if (key) start(key, entry(key, stable)); }, [key, stable]);
  return { ...state, retry };
}

/** Drop cached data (e.g. after sign-out, or Reset data) so the next screen loads fresh. */
/* An ended session: drop everything read as that user (nothing re-reads; the shell is leaving for Sign in). */
onSessionEnd(() => {
  for (const e of cache.values()) { e.ctrl?.abort(); if (e.slowTimer) clearTimeout(e.slowTimer); }
  cache.clear();
});

export function clearQueryCache() {
  for (const [key, e] of cache) {
    if (e.listeners.size) start(key, e);
    else { e.ctrl?.abort(); cache.delete(key); }
  }
}
