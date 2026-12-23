/* The browser's own view of the network: navigator.onLine and its online / offline events. Offline turns primary
   buttons secondary and shows the offline banner; coming back online re-runs the loads that failed (query.ts). */
export { SLOW_LINE_AFTER_MS } from '@/shared/data/copy';

export function subscribeConnection(listener: () => void): () => void {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

export const isOnline = (): boolean => navigator.onLine;
