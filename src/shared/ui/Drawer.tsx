'use client';
/* Side drawer (the nav on narrow screens). Modal like Dialog: focus trapped, Escape closes, the app is inert,
   focus returns to the opener. */
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { trapTab } from '@/shared/lib/focus';

export function Drawer({ open, label, onClose, side = 'left', children }: { open: boolean; label: string; onClose: () => void; side?: 'left' | 'right'; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const root = document.querySelector<HTMLElement>('[data-app-root]');
    if (root) root.inert = true;
    box.current?.querySelector<HTMLElement>('a,button')?.focus();
    return () => { if (root) root.inert = false; if (opener?.isConnected) opener.focus(); };
  }, [open]);
  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <>
      <div className="drawer-scrim" onMouseDown={() => closeRef.current()} />
      <div
        ref={box}
        className={`drawer${side === 'right' ? ' right' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); } else if (box.current) trapTab(e, box.current); }}
      >
        {children}
      </div>
    </>,
    document.body,
  );
}
