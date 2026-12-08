'use client';
import { useSyncExternalStore } from 'react';
import { getMode, modeConfig, serverMode, subscribeConnection } from '@/shared/lib/api/connection';
import type { ConnectionMode } from '@/shared/types/data';

/** The simulated connection mode (Review tools). Offline turns primary buttons secondary and shows the banner. */
export function useConnectionMode(): ConnectionMode {
  return useSyncExternalStore(subscribeConnection, getMode, serverMode);
}
export function useOffline(): boolean {
  return modeConfig(useConnectionMode()).result === 'offline';
}
