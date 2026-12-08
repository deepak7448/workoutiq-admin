'use client';
/* App-wide client state: toasts, live announcements, the unsaved-changes guard. The toast stack sits outside the
   app root so a modal (which makes the app inert) never hides an error. */
import type { ReactNode } from 'react';
import { AnnounceProvider } from '@/shared/store/announce';
import { NavGuardProvider } from '@/shared/store/navGuard';
import { ToastProvider, ToastStack } from '@/shared/store/toast';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <AnnounceProvider>
        <NavGuardProvider>
          {children}
          <ToastStack />
        </NavGuardProvider>
      </AnnounceProvider>
    </ToastProvider>
  );
}
