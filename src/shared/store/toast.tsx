'use client';
/* Typed toasts (look B admin, fitzone-admin-v1.html; copy_admin toast.note + toast.note_v2):
   - one stack, bottom right, newest on top, at most 3 (the oldest that doesn't hold focus goes, non-errors first);
   - success / info hide after 8 s, warning after 10 s, errors stay until dismissed or replaced;
   - error is role="alert" (assertive), the others role="status" (polite); the text is written a beat after the toast
     is attached, so screen readers announce it; a hidden type word ("Error: …") leads the message;
   - every toast has a close button (toast.dismiss); there is NO Retry button: each error says what to do and focus
     stays on the action's own button. The only action is Undo, on the toasts the prototype has it on;
   - timers pause while the pointer is over a toast or focus is in it; a toast never takes focus; Escape closes the
     focused toast; closing returns focus (next toast, else where it came from, else the page title);
   - the stack lifts above the Save bar and any primary button it would cover. */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { t } from '@/shared/copy';
import { focusPageTitle } from '@/shared/lib/focus';

export type ToastType = 'success' | 'error' | 'info' | 'warning';
export interface ToastOptions {
  /** Replaces any toast with the same key (e.g. `act:ex-save`, `conn`). */
  key?: string;
  /** Only Undo, and only where the prototype has it (exercise Move to draft, featured Remove). */
  action?: { label: string; fn: () => void };
  /** id for the message element, so a button can point aria-describedby at it. */
  msgId?: string;
  onClose?: () => void;
}
interface ToastItem extends ToastOptions { id: number; type: ToastType; text: string }

export const TOAST_MS: Record<ToastType, number> = { success: 8000, info: 8000, warning: 10000, error: 0 };
export const TOAST_MAX = 3;

interface ToastApi {
  show: (text: string, type?: ToastType, o?: ToastOptions) => number;
  dismiss: (keyOrId: string | number) => void;
  /** Dismiss every toast (sign out). */
  clear: () => void;
  /** Remove the action (Undo) from the toast with this key, keeping its message (e.g. after leaving the screen). */
  dropAction: (key: string) => void;
}
const Ctx = createContext<ToastApi | null>(null);
const ItemsCtx = createContext<{ items: ToastItem[]; close: (id: number, o?: { silent?: boolean; toRet?: boolean }) => void } | null>(null);

export function useToast(): ToastApi {
  const c = useContext(Ctx);
  if (!c) throw new Error('useToast needs <ToastProvider>');
  return c;
}

let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const itemsRef = useRef(items);
  useEffect(() => { itemsRef.current = items; }, [items]);

  const close = useCallback((id: number, o: { silent?: boolean } = {}) => {
    const it = itemsRef.current.find((x) => x.id === id);
    setItems((xs) => xs.filter((x) => x.id !== id));
    if (it && !o.silent) it.onClose?.();
  }, []);

  const show = useCallback((text: string, type: ToastType = 'success', o: ToastOptions = {}) => {
    const id = nextId++;
    setItems((xs) => {
      let next = o.key ? xs.filter((x) => x.key !== o.key) : xs.slice();
      next = [{ ...o, id, type, text }, ...next];
      while (next.length > TOAST_MAX) {
        const active = typeof document !== 'undefined' ? document.activeElement : null;
        const old = next.slice(1).reverse().filter((x) => !document.getElementById(`toast-${x.id}`)?.contains(active));
        const victim = old.find((x) => x.type !== 'error') ?? old[0];
        if (!victim) break;
        next = next.filter((x) => x !== victim);
      }
      return next;
    });
    return id;
  }, []);

  const dismiss = useCallback((keyOrId: string | number) => {
    setItems((xs) => xs.filter((x) => (typeof keyOrId === 'number' ? x.id !== keyOrId : x.key !== keyOrId)));
  }, []);
  const clear = useCallback(() => setItems([]), []);
  const dropAction = useCallback((key: string) => {
    setItems((xs) => (xs.some((x) => x.key === key && x.action) ? xs.map((x) => (x.key === key ? { ...x, action: undefined } : x)) : xs));
  }, []);

  const api = useMemo(() => ({ show, dismiss, clear, dropAction }), [show, dismiss, clear, dropAction]);
  const itemsValue = useMemo(() => ({ items, close }), [items, close]);
  return (
    <Ctx.Provider value={api}>
      <ItemsCtx.Provider value={itemsValue}>{children}</ItemsCtx.Provider>
    </Ctx.Provider>
  );
}

const ICON_PATHS: Record<ToastType | 'close', ReactNode> = {
  success: <><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.7 2.7L16 9.8" /></>,
  error: <><path d="M8.2 3h7.6L21 8.2v7.6L15.8 21H8.2L3 15.8V8.2z" /><path d="M12 7.5v5.5M12 16.5v.01" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.5v.01" /></>,
  warning: <><path d="M12 3.5L2.8 19.5h18.4z" /><path d="M12 10v4.5M12 16.8v.01" /></>,
  close: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
};
/** The toast's own stroke icons: each type has a different shape, so the type never rests on colour. */
export function ToastIcon({ name }: { name: ToastType | 'close' }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {ICON_PATHS[name]}
    </svg>
  );
}

function ToastView({ item, onClose, retRef }: { item: ToastItem; onClose: (id: number, o?: { silent?: boolean; toRet?: boolean }) => void; retRef: React.RefObject<HTMLElement | null> }) {
  const [text, setText] = useState('');
  const left = useRef(TOAST_MS[item.type]);
  const started = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const el = useRef<HTMLDivElement>(null);

  // written after attach so the live region exists before its text changes
  useEffect(() => { const h = setTimeout(() => setText(item.text), 30); return () => clearTimeout(h); }, [item.text]);

  const arm = useCallback(() => {
    if (!TOAST_MS[item.type] || held.current) return;
    if (timer.current) clearTimeout(timer.current);
    started.current = Date.now();
    timer.current = setTimeout(() => onClose(item.id), left.current);
  }, [item.id, item.type, onClose]);
  const hold = () => {
    if (!TOAST_MS[item.type] || held.current) return;
    held.current = true;
    if (timer.current) clearTimeout(timer.current);
    left.current = Math.max(1000, left.current - (Date.now() - started.current));
  };
  const release = () => {
    const node = el.current;
    if (!held.current || !node || node.matches(':hover') || node.contains(document.activeElement)) return;
    held.current = false;
    arm();
  };
  useEffect(() => { arm(); return () => { if (timer.current) clearTimeout(timer.current); }; }, [arm]);

  return (
    <div
      ref={el}
      id={`toast-${item.id}`}
      className="toast"
      data-type={item.type}
      role={item.type === 'error' ? 'alert' : 'status'}
      aria-atomic="true"
      onMouseEnter={hold}
      onMouseLeave={release}
      onFocus={(e) => { if (e.relatedTarget instanceof HTMLElement && !e.currentTarget.parentElement?.contains(e.relatedTarget)) retRef.current = e.relatedTarget; hold(); }}
      onBlur={() => setTimeout(release, 0)}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(item.id); } }}
    >
      <span className="toast-ico"><ToastIcon name={item.type} /></span>
      <p className="toast-msg" id={item.msgId}>
        {text && <><span className="sr-only">{t(`toast.type_${item.type}`)}: </span>{text}</>}
      </p>
      {item.action && (
        <button type="button" className="btn btn-sm btn-secondary toast-act" onClick={() => { onClose(item.id, { silent: true, toRet: true }); item.action?.fn(); }}>
          {item.action.label}
        </button>
      )}
      <button type="button" className="toast-x" aria-label={t('toast.dismiss')} onClick={() => onClose(item.id)}>
        <ToastIcon name="close" />
      </button>
    </div>
  );
}

/** Rendered once by the app shell. */
export function ToastStack() {
  const c = useContext(ItemsCtx);
  const box = useRef<HTMLDivElement>(null);
  const ret = useRef<HTMLElement | null>(null);
  if (!c) throw new Error('ToastStack needs <ToastProvider>');
  const { items, close } = c;

  // Close with focus management: if focus was inside the toast, move it to the next toast, else back where it came
  // from, else the page title.
  const closeWithFocus = useCallback((id: number, o: { silent?: boolean; toRet?: boolean } = {}) => {
    const node = document.getElementById(`toast-${id}`);
    const hadFocus = !!node && node.contains(document.activeElement);
    const list = [...(box.current?.querySelectorAll<HTMLElement>('.toast') ?? [])];
    const i = node ? list.indexOf(node) : -1;
    const next = hadFocus && !o.toRet ? list[i + 1] ?? list[i - 1] : null;
    close(id, o);
    if (!hadFocus) return;
    requestAnimationFrame(() => {
      const r = ret.current;
      if (next && next.isConnected) next.querySelector<HTMLElement>('.toast-x')?.focus();
      else if (r && r.isConnected && r.offsetParent !== null && !r.closest('[inert]')) r.focus();
      else focusPageTitle();
    });
  }, [close]);

  // Keep the stack in the top-right, clear of the Top bar, primary buttons and the focused element (WCAG 2.4.11:
  // a persistent error toast must not hide the field the keyboard is on): push it below anything it would cover.
  const place = useCallback(() => {
    const b = box.current;
    if (!b || !b.children.length) return;
    const topBar = document.querySelector<HTMLElement>('.atop');
    const minTop = topBar && topBar.offsetParent !== null ? Math.ceil(topBar.getBoundingClientRect().bottom) + 12 : 20;
    const focused = document.activeElement instanceof HTMLElement && document.activeElement !== document.body && !b.contains(document.activeElement)
      ? [document.activeElement] : [];
    const avoid = [...document.querySelectorAll<HTMLElement>('.save-bar, .btn-primary, [data-prim], .pv-bar'), ...focused]
      .filter((x) => x.offsetParent !== null && !b.contains(x) && !x.closest('[role="dialog"],[role="alertdialog"]'))
      .map((x) => x.getBoundingClientRect())
      .filter((r) => r.width > 0);
    let top = minTop;
    b.style.top = `${top}px`;
    b.style.bottom = 'auto';
    for (let k = 0; k < 10; k++) {
      const br = b.getBoundingClientRect();
      const hit = avoid.find((r) => r.left < br.right && r.right > br.left && r.top < br.bottom && r.bottom > br.top);
      if (!hit) break;
      // never push the stack off the bottom of the window
      const next = Math.min(Math.ceil(hit.bottom) + 8, Math.max(minTop, window.innerHeight - br.height - 8));
      if (next <= top) break;
      top = next;
      b.style.top = `${top}px`;
    }
  }, []);
  useLayoutEffect(() => { place(); }, [items, place]);
  useEffect(() => {
    const on = () => place();
    window.addEventListener('scroll', on, true);
    window.addEventListener('resize', on);
    document.addEventListener('focusin', on);
    return () => { window.removeEventListener('scroll', on, true); window.removeEventListener('resize', on); document.removeEventListener('focusin', on); };
  }, [place]);

  return (
    <div className="toasts" ref={box}>
      {items.map((it) => <ToastView key={it.id} item={it} onClose={closeWithFocus} retRef={ret} />)}
    </div>
  );
}
