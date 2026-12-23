/* TEST-ONLY. The fake backend's connection, like the prototypes' Review tools (copy_states.json `simulation`):
     Normal        everything answers at once
     Slow          every request takes 15 s; "Still loading" shows after 10 s (slow_line_after_ms)
     Offline       requests fail at once with kind 'offline'; the browser reports offline (navigator.onLine false)
     Server error  requests fail after 1.5 s with kind 'server'
   setMode() also fires the browser's online / offline event, so the app reacts as it does to a real network change. */
import copyStatesJson from '@/data/copy_states.json';
import { ApiError } from '@/shared/lib/api/errors';
import { SLOW_LINE_AFTER_MS } from '@/shared/lib/api/connection';
import type { ConnectionMode, SimulationMode } from './types';

const MODES = copyStatesJson.simulation.modes as SimulationMode[];
let mode: ConnectionMode = 'normal';

const modeConfig = (): SimulationMode => MODES.find((x) => x.id === mode) ?? MODES[0];

// jsdom's navigator.onLine is always true: follow the simulated mode instead
if (typeof navigator !== 'undefined') {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => modeConfig().result !== 'offline' });
}

/** Switch the simulated connection; the app hears it as the browser's online / offline event. */
export function setMode(next: ConnectionMode): void {
  if (next === mode) return;
  mode = next;
  window.dispatchEvent(new Event(modeConfig().result === 'offline' ? 'offline' : 'online'));
}

/** Back to Normal without telling anyone (between tests). */
export function resetConnection(): void {
  mode = 'normal';
}

const abortError = () => new ApiError('cancelled');

/* Re-reads right after a change skip the simulated delay (the prototype re-renders from its store at once). Only
   calls started synchronously inside fn are affected. */
let bypass = 0;
export function unsimulated(fn: () => void): void {
  bypass++;
  try {
    fn();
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
