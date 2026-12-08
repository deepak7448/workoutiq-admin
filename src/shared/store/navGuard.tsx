'use client';
/* "Discard changes?" when leaving a form with unsaved changes (PLAN.md v0.9 states).
   A form calls useUnsavedChanges(dirty). Every in-app navigation goes through AppLink / useGuardedNavigate, which
   ask first; closing or reloading the tab gets the browser's own prompt (beforeunload). */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { t } from '@/shared/copy';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';

interface Guard {
  setDirty: (id: string, dirty: boolean) => void;
  /** Run `then` now, or after the user confirms Discard. */
  confirmLeave: (then: () => void) => void;
  isDirty: () => boolean;
}
const Ctx = createContext<Guard | null>(null);

export function NavGuardProvider({ children }: { children: ReactNode }) {
  const dirty = useRef(new Set<string>());
  const [pending, setPending] = useState<(() => void) | null>(null);

  const setDirty = useCallback((id: string, d: boolean) => { if (d) dirty.current.add(id); else dirty.current.delete(id); }, []);
  const isDirty = useCallback(() => dirty.current.size > 0, []);
  const confirmLeave = useCallback((then: () => void) => {
    if (!dirty.current.size) { then(); return; }
    setPending(() => then);
  }, []);

  useEffect(() => {
    const on = (e: BeforeUnloadEvent) => { if (dirty.current.size) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', on);
    return () => window.removeEventListener('beforeunload', on);
  }, []);

  const value = useMemo(() => ({ setDirty, confirmLeave, isDirty }), [setDirty, confirmLeave, isDirty]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <Dialog
        open={pending !== null}
        alert
        title={t('discard.title')}
        description={t('discard.body')}
        onClose={() => setPending(null)}
        actions={<>
          <Button onClick={() => setPending(null)}>{t('discard.keep')}</Button>
          <Button variant="danger" icon="delete" onClick={() => { const go = pending; dirty.current.clear(); setPending(null); go?.(); }}>{t('discard.confirm')}</Button>
        </>}
      />
    </Ctx.Provider>
  );
}

function useGuard(): Guard {
  const g = useContext(Ctx);
  if (!g) throw new Error('needs <NavGuardProvider>');
  return g;
}

/** Register a form's dirty state (cleared on unmount). */
export function useUnsavedChanges(dirty: boolean) {
  const { setDirty } = useGuard();
  const id = useId();
  useEffect(() => { setDirty(id, dirty); return () => setDirty(id, false); }, [id, dirty, setDirty]);
}

export function useConfirmLeave() {
  return useGuard().confirmLeave;
}

/** router.push that asks "Discard changes?" first when a form is dirty. */
export function useGuardedNavigate() {
  const router = useRouter();
  const { confirmLeave } = useGuard();
  return useCallback((href: string) => confirmLeave(() => router.push(href)), [router, confirmLeave]);
}

/** next/link that respects unsaved changes. Use it for every in-app link. */
export function AppLink({ onClick, href, ...rest }: ComponentProps<typeof Link> & { href: string }) {
  const { isDirty, confirmLeave } = useGuard();
  const router = useRouter();
  return (
    <Link
      href={href}
      {...rest}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (isDirty()) { e.preventDefault(); confirmLeave(() => router.push(href)); }
      }}
    />
  );
}
