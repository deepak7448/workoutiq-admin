/* Focus helpers shared by the shell, dialogs and toasts. The page title (PageHeader's h1) carries
   data-page-title and tabIndex -1; route changes and closed overlays fall back to it. */
export function focusPageTitle(): void {
  if (typeof document === 'undefined') return;
  const h = document.querySelector<HTMLElement>('[data-page-title]');
  h?.focus({ preventScroll: false });
}

/* Sign-in and sign-out swap the whole layout (the shell mounts or unmounts), so the shell's route-change focus
   doesn't run. The side that navigates asks for title focus; the screen that arrives takes the request once and
   focuses its h1 (WCAG 2.4.3: focus never stays on <body>). */
let titleFocusRequested = false;
export function requestTitleFocus(): void { titleFocusRequested = true; }
export function takeTitleFocusRequest(): boolean {
  const v = titleFocusRequested;
  titleFocusRequested = false;
  return v;
}

const FOCUSABLE = 'button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])';

/** Visible, enabled focusable elements inside a container, in DOM order. */
function focusables(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.closest('[inert]') && (el.offsetParent !== null || el === document.activeElement || process.env.NODE_ENV === 'test'));
}

/** Keep Tab / Shift+Tab inside `root` (modal dialogs and the nav drawer). */
export function trapTab(e: KeyboardEvent | React.KeyboardEvent, root: HTMLElement): void {
  if (e.key !== 'Tab') return;
  const els = focusables(root);
  if (!els.length) { e.preventDefault(); return; }
  const first = els[0];
  const last = els[els.length - 1];
  const active = document.activeElement;
  if (!root.contains(active)) { e.preventDefault(); first.focus(); return; }
  if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
}
