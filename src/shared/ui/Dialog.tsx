'use client';
/* Modal dialog: role dialog (or alertdialog for confirmations that interrupt), aria-modal, labelled by its title,
   described by its one intro sentence (`description`, never the whole body: a form's fields would be read twice).
   Focus moves in (initialFocus, else the first field, else the title), Tab is trapped,
   Escape closes, the rest of the app is inert, and focus returns to the opener (else the page title). */
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { focusPageTitle, trapTab } from '@/shared/lib/focus';
import { Icon, IconTile, type IconName } from './Icon';

export interface DialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children?: ReactNode;
  /** Buttons, right aligned. Cancel first, the confirm action last. */
  actions?: ReactNode;
  alert?: boolean;
  wide?: boolean;
  /** CSS selector inside the dialog to focus first. */
  initialFocus?: string;
  /** Status line (useAction().statusSlot) above the actions. */
  status?: ReactNode;
  /** The intro sentence, first in the body; the dialog's aria-describedby points at it only. */
  description?: ReactNode;
  /** A warning read before the intro sentence (icon + text, .field-warn); also in aria-describedby. */
  warning?: string;
  /** An icon tile before the title; the intro sentence then sits under the title as its lead. */
  icon?: IconName;
}

const APP_ROOT = '[data-app-root]';

export function Dialog({ open, title, onClose, children, actions, alert = false, wide = false, initialFocus, status, description, warning, icon }: DialogProps) {
  const box = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  const tid = useId();
  const bid = useId();
  const wid = useId();

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    const root = document.querySelector<HTMLElement>(APP_ROOT);
    if (root) root.inert = true;
    const b = box.current;
    const first = (initialFocus && b?.querySelector<HTMLElement>(initialFocus)) || b?.querySelector<HTMLElement>('input,textarea,[role="combobox"]') || b?.querySelector<HTMLElement>('h2');
    first?.focus();
    return () => {
      if (root) root.inert = false;
      const op = opener.current as HTMLElement | null;
      requestAnimationFrame(() => {
        if (document.querySelector('[role="dialog"],[role="alertdialog"]')) return;
        // The screen already moved focus (e.g. to the first invalid field after a refused save): keep it there.
        if (document.activeElement && document.activeElement !== document.body) return;
        if (op && op.isConnected && op.offsetParent !== null) op.focus();
        else focusPageTitle();
      });
    };
    // initialFocus is read once on open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div className="scrim" onMouseDown={(e) => { if (e.target === e.currentTarget && !alert) closeRef.current(); }}>
      <div
        ref={box}
        className={`dlg${wide ? ' wide' : ''}`}
        role={alert ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={tid}
        aria-describedby={[warning ? wid : '', description ? bid : ''].filter(Boolean).join(' ') || undefined}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); return; }
          if (box.current) trapTab(e, box.current);
        }}
      >
        {icon ? (
          <div className="dlg-head">
            <IconTile name={icon} />
            <div>
              <h2 id={tid} tabIndex={-1}>{title}</h2>
              {description && <p id={bid}>{description}</p>}
            </div>
          </div>
        ) : <h2 id={tid} tabIndex={-1}>{title}</h2>}
        <div className="dlg-body">
          {warning && <p className="field-warn" id={wid}><Icon name="warning" size="sm" /><span>{warning}</span></p>}
          {!icon && description && <p id={bid}>{description}</p>}
          {children}
        </div>
        {status}
        {actions && <div className="dlg-actions">{actions}</div>}
      </div>
    </div>,
    document.body,
  );
}
