'use client';
import { useSyncExternalStore } from 'react';
import { isOnline, subscribeConnection } from '@/shared/lib/api/connection';

/** True while the browser has no network. Offline turns primary buttons secondary and shows the banner. */
export function useOffline(): boolean {
  // the server render assumes online
  return useSyncExternalStore(subscribeConnection, () => !isOnline(), () => false);
}
