'use client';
/* Actions on a table's selected rows, as a row above the table (user 2026-12-25): "N selected", Clear selection, then
   the caller's action buttons. Shown only while rows are selected; with none it collapses to its live count alone
   (visually hidden), so "0 selected" is still announced after Clear selection. */
import { forwardRef, type ReactNode } from 'react';
import { t } from '@/shared/copy';
import { Button } from './Button';

/** Moves focus to the first selection checkbox of the table panel `el` is in (the table's "select page", or the
    first card's). For when the selection empties and the bar's buttons go away, so focus doesn't drop to <body>
    (WCAG 2.4.3). After the next frame, so a closing dialog has given the page back (it is inert while open). */
export function focusSelection(el: HTMLElement | null): void {
  requestAnimationFrame(() => el?.closest('.tpanel')?.querySelector<HTMLInputElement>('input[type="checkbox"]')?.focus());
}

interface BulkBarProps {
  /** The group's name ("Bulk actions"). */
  label: string;
  /** "3 selected" */
  countText: string;
  count: number;
  onClear: () => void;
  /** The action buttons. */
  children: ReactNode;
}

export const BulkBar = forwardRef<HTMLDivElement, BulkBarProps>(function BulkBar({ label, countText, count, onClear, children }, ref) {
  const none = count === 0;
  return (
    <div ref={ref} className="bulk-bar" role="group" aria-label={label} data-empty={none || undefined}>
      <span className={none ? 'sr-only' : 'bulk-count'} aria-live="polite">{countText}</span>
      {!none && <>
        <Button variant="ghost" onClick={(e) => { const bar = e.currentTarget.parentElement; onClear(); focusSelection(bar); }}>{t('common.clear_selection')}</Button>
        <span className="sp" />
        {children}
      </>}
    </div>
  );
});
