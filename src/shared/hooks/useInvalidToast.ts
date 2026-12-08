'use client';
/* After a submit with field errors: one error toast that counts them (with the field's own message when there is
   one and the line stays under 90 characters), and focus on the first invalid field. */
import { useCallback } from 'react';
import { t, tn } from '@/shared/copy';
import { useToast } from '@/shared/store/toast';

export function invalidText(messages: string[]): string {
  const n = messages.length;
  if (n !== 1) return tn('toast.invalid', n);
  const one = `${t('toast.invalid_one')} ${messages[0]}`;
  return one.length <= 90 ? one : t('toast.invalid_one_fix');
}

export function useInvalidToast() {
  const toast = useToast();
  return useCallback((errors: Record<string, string>, firstFieldId?: string) => {
    const msgs = Object.values(errors).filter(Boolean);
    if (!msgs.length) return;
    toast.show(invalidText(msgs), 'error', { key: 'invalid' });
    if (firstFieldId) document.getElementById(firstFieldId)?.focus();
  }, [toast]);
}
