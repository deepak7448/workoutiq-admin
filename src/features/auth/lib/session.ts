'use client';
/* The signed-in staff member, from the API's session (useSyncExternalStore: every component sees the same value,
   sign-in / sign-out / "Sign in as" update all of them). Sign-out clears toasts' and queries' state. */
import { useCallback, useSyncExternalStore } from 'react';
import { getApi } from '@/shared/lib/api';
import { clearQueryCache } from '@/shared/lib/api/query';
import type { Session } from '@/shared/types/admin';

const none = () => null;
const subscribe = (l: () => void) => getApi().auth.subscribe(l);
const snapshot = () => getApi().auth.session();

export function useSession(): Session | null {
  return useSyncExternalStore(subscribe, snapshot, none);
}

export function useSignOut() {
  return useCallback(async () => {
    await getApi().auth.signOut();
    clearQueryCache();
  }, []);
}
