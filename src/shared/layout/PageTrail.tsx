'use client';
/* The current page's trail for the top bar ("Users › Diya R.", or just "Dashboard"). The page header publishes it
   (PublishTrail renders nothing); the top bar reads it. One page at a time, so one module-level value is enough. */
import { useEffect, useSyncExternalStore } from 'react';
import type { Crumb } from './Breadcrumbs';

let trail: Crumb[] = [];
const listeners = new Set<() => void>();

function setTrail(next: Crumb[]) {
  trail = next;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

const EMPTY: Crumb[] = [];

export function useTrail(): Crumb[] {
  return useSyncExternalStore(subscribe, () => trail, () => EMPTY);
}

export function PublishTrail({ items }: { items: Crumb[] }) {
  // the crumbs array is rebuilt on every render of the page; publish only when its content changes
  const key = JSON.stringify(items);
  useEffect(() => {
    setTrail(JSON.parse(key) as Crumb[]);
    return () => setTrail(EMPTY);
  }, [key]);
  return null;
}
