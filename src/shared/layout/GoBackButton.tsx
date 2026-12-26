'use client';
/* "Go back" to the previous page. Shown only when this tab has a page to go back to (not on a link opened fresh). */
import { useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/shared/ui/Button';

const noSubscribe = () => () => {};

export function GoBackButton({ label }: { label: string }) {
  const router = useRouter();
  // The server has no history: it renders nothing, and the browser adds the button after hydration.
  const canGoBack = useSyncExternalStore(noSubscribe, () => window.history.length > 1, () => false);
  if (!canGoBack) return null;
  return <Button variant="quiet" icon="arrow_back" onClick={() => router.back()}>{label}</Button>;
}
