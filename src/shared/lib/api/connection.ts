/* Simulated connection for the demo API (same behaviour as the prototypes, copy_states.json `simulation`):
     Normal        everything answers at once
     Slow          every request takes 15 s; "Still loading" shows after 10 s (slow_line_after_ms)
     Offline       requests fail at once with kind 'offline'; nothing reaches the "server"
     Server error  requests fail after 1.5 s with kind 'server'
   Switched from the dev toolbar ("Review tools"), never from product UI. A real HTTP client ignores this module. */
import { SIMULATION } from '@/shared/data/copy';
import { readJson, writeJson, STORAGE_KEYS } from '@/shared/storage';
import type { ConnectionMode, SimulationMode } from '@/shared/types/data';
import { ApiError } from './errors';

export const MODES: SimulationMode[] = SIMULATION.modes;
export const SLOW_LINE_AFTER_MS = SIMULATION.slow_line_after_ms;

type Listener = () => void;
const listeners = new Set<Listener>();

let mode: ConnectionMode = SIMULATION.default;
/** Bumps on every mode change. Loads started under an older epoch restart when a screen asks again. */
let epoch = 0;
let hydrated = false;

function hydrate() {
  if (hydrated) return;
  hydrated = true;
  const saved = readJson<ConnectionMode>(STORAGE_KEYS.connection, 'session');
  if (saved && MODES.some((m) => m.id === saved)) mode = saved;
}

export function getMode(): ConnectionMode {
  hydrate();
  return mode;
}
export function getEpoch(): number {
  return epoch;
}
export function modeConfig(m: ConnectionMode = getMode()): SimulationMode {
  return MODES.find((x) => x.id === m) ?? MODES[0];
}
export const isOffline = () => modeConfig().result === 'offline';

/** Change the mode. Returns true when the connection "came back" (offline -> a working mode). */
export function setMode(next: ConnectionMode): boolean {
  hydrate();
  if (next === mode || !MODES.some((m) => m.id === next)) return false;
  const back = modeConfig(mode).result === 'offline' && modeConfig(next).result === 'success';
  mode = next;
  epoch++;
  writeJson(STORAGE_KEYS.connection, mode, 'session');
  listeners.forEach((l) => l());
  return back;
}

export function subscribeConnection(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Server snapshot for useSyncExternalStore: the default mode (nothing is stored on the server). */
export const serverMode = (): ConnectionMode => SIMULATION.default;

function abortError() {
  return new ApiError('cancelled');
}

/* Re-reads after a local change skip the simulated delay (the prototype re-renders from its store at once). Only
   calls started synchronously inside fn are affected. */
let bypass = 0;
export function runUnsimulated<T>(fn: () => Promise<T>): Promise<T> {
  bypass++;
  try {
    return fn();
  } finally {
    bypass--;
  }
}

/** Waits like a request on the current connection: resolves when it "reached the server", or rejects with
    ApiError offline / server / cancelled. Normal resolves on the next microtask. */
export function simulateRequest(signal?: AbortSignal): Promise<void> {
  const m = modeConfig();
  if (signal?.aborted) return Promise.reject(abortError());
  if (bypass > 0) return Promise.resolve();
  if (m.result === 'offline') return Promise.reject(new ApiError('offline'));
  if (!m.delay_ms) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const h = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      if (m.result === 'success') resolve();
      else reject(new ApiError('server'));
    }, m.delay_ms);
    const onAbort = () => { clearTimeout(h); reject(abortError()); };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export interface TransferOptions {
  /** 0..100, whole numbers, never goes down. */
  onProgress?: (pct: number) => void;
  /** Called once if the transfer passes SLOW_LINE_AFTER_MS. */
  onSlow?: () => void;
  signal?: AbortSignal;
}

/** An upload's transfer over the current connection: Normal ~1 s, Slow 15 s (onSlow after 10 s), Server error fails
    part-way (60 %), Offline fails at once. Resolves when the bytes are "sent". */
export function simulateTransfer(o: TransferOptions = {}): Promise<void> {
  const m = modeConfig();
  if (o.signal?.aborted) return Promise.reject(abortError());
  if (m.result === 'offline') return Promise.reject(new ApiError('offline'));
  const total = m.delay_ms || 1000;
  const failAt = m.result === 'server' ? 0.6 : 2;
  const step = Math.max(100, Math.round(total / 10));
  const t0 = Date.now();
  let slow = false;
  return new Promise((resolve, reject) => {
    let h: ReturnType<typeof setTimeout>;
    const onAbort = () => { clearTimeout(h); reject(abortError()); };
    o.signal?.addEventListener('abort', onAbort, { once: true });
    const done = (fn: () => void) => { o.signal?.removeEventListener('abort', onAbort); fn(); };
    o.onProgress?.(0);
    const tick = () => {
      const p = Math.min(1, (Date.now() - t0) / total);
      if (p >= failAt) { done(() => reject(new ApiError('server'))); return; }
      o.onProgress?.(Math.floor(p * 100));
      if (!slow && Date.now() - t0 > SLOW_LINE_AFTER_MS) { slow = true; o.onSlow?.(); }
      if (p >= 1) { done(resolve); return; }
      h = setTimeout(tick, step);
    };
    h = setTimeout(tick, step);
  });
}

/** Test helper: back to the default mode with no listeners notified about history. */
export function __resetConnectionForTests() {
  mode = SIMULATION.default;
  epoch = 0;
  hydrated = true;
}
