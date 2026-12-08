'use client';
import { useSyncExternalStore } from 'react';

const noop = () => () => undefined;
/** False during server render and hydration, true after: gate anything read from browser storage. */
export function useHydrated(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}
