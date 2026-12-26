'use client';
/* A popup placed under its trigger and dismissed from outside: shared by MenuButton and SelectMenu.
   The popup is position: fixed (so a table's or card's scroll box never clips it), under the trigger, or above it when
   there is no room below. `align`: 'end' lines up the right edges (a ⋯ menu), 'start' the left edges and makes the
   popup at least as wide as the trigger (a select). A pointer down outside `wrap`, a page scroll (not one inside the
   popup) or a resize closes it. Returns the ref to put on the popup. */
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

const GAP_PX = 6;

export function useFloatingMenu<T extends HTMLElement>({ open, close, wrap, trigger, align }: {
  open: boolean;
  /** Must be stable (useCallback): the listeners are added once per opening. */
  close: () => void;
  wrap: RefObject<HTMLElement | null>;
  trigger: () => HTMLElement | null | undefined;
  align: 'start' | 'end';
}): RefObject<T | null> {
  const menu = useRef<T>(null);
  useLayoutEffect(() => {
    const m = menu.current;
    const b = trigger();
    if (!open || !m || !b) return;
    const r = b.getBoundingClientRect();
    if (align === 'start') m.style.minWidth = `${r.width}px`;
    const below = r.bottom + GAP_PX + m.offsetHeight <= window.innerHeight;
    m.style.top = `${below ? r.bottom + GAP_PX : Math.max(GAP_PX, r.top - GAP_PX - m.offsetHeight)}px`;
    const left = align === 'end' ? r.right - m.offsetWidth : Math.min(r.left, window.innerWidth - GAP_PX - m.offsetWidth);
    m.style.left = `${Math.max(GAP_PX, left)}px`;
    // the trigger and align don't change while it is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) close(); };
    const onScroll = (e: Event) => { if (!menu.current?.contains(e.target as Node)) close(); };
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
    };
  }, [open, close, wrap]);

  return menu;
}
