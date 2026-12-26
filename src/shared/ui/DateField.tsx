'use client';
/* The one date field (user 2026-12-26: the browser's native calendar is unstyled and spills out of dialogs). The
   button (role=combobox, as SelectMenu) shows the date in words ("1 Dec 2026") with a calendar icon; it opens the
   standard react-day-picker calendar (its own layout and style.css, themed in forms.css) placed by useFloatingMenu, so a dialog never clips it and it flips up when
   there is no room below. Keys in the grid come from react-day-picker (WAI-ARIA date picker: arrows, PageUp/PageDown
   for months, Home/End, Enter); Escape closes only the calendar (a dialog around it stays open) and returns focus to
   the button, as does picking a day. min/max dim the days outside them and refuse them. Today picks today (when
   allowed); Clear only shows on an optional field. The value stays an ISO "YYYY-MM-DD" string. */
import { useCallback, useId, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { DayPicker, type Matcher } from 'react-day-picker';
import { t } from '@/shared/copy';
import { useFloatingMenu } from '@/shared/hooks/useFloatingMenu';
import { fmtDate, todayIst } from '@/shared/lib/format';
import { FieldShell, useFieldIds, type FieldBase } from './Field';
import { Icon } from './Icon';

/** "2026-12-01" -> a local Date (midnight), or undefined for anything else. */
function toDate(iso: string | undefined): Date | undefined {
  const [y, m, d] = (iso ?? '').split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d) : undefined;
}
const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

interface DateFieldProps extends FieldBase {
  value: string;
  onChange: (iso: string) => void;
  /** First and last day that may be picked (ISO). */
  min?: string;
  max?: string;
}

export function DateField({ value, onChange, min, max, ...field }: DateFieldProps) {
  const ids = useFieldIds(field);
  const popupId = `${useId().replace(/:/g, '')}-cal`;
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const popup = useFloatingMenu<HTMLDivElement>({ open, close, wrap, trigger: () => button.current, align: 'start' });

  const today = todayIst();
  const outOfRange = (iso: string) => Boolean((min && iso < min) || (max && iso > max));
  const disabled: Matcher[] = [];
  const minDate = toDate(min);
  const maxDate = toDate(max);
  if (minDate) disabled.push({ before: minDate });
  if (maxDate) disabled.push({ after: maxDate });

  const closeToButton = () => { setOpen(false); button.current?.focus(); };
  const pick = (iso: string) => {
    closeToButton();
    if (iso !== value) onChange(iso);
  };
  const onPopupKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape') return;
    // stop here so a dialog around it stays open
    e.preventDefault();
    e.stopPropagation();
    closeToButton();
  };
  // Tab out of the calendar closes it. Focus going nowhere (a press on a disabled day) keeps it open; a click
  // outside is closed by useFloatingMenu.
  const onPopupBlur = (e: FocusEvent<HTMLDivElement>) => {
    const to = e.relatedTarget as Node | null;
    if (to && !wrap.current?.contains(to)) close();
  };

  return (
    <FieldShell f={field} ids={ids}>
      <div className="datef" ref={wrap} data-open={open || undefined}>
        <button ref={button} type="button" role="combobox" className="in datef-btn" {...ids.aria}
          aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? popupId : undefined} onClick={() => setOpen((o) => !o)}
          onKeyDown={(e) => { if (e.key === 'ArrowDown' && !open) { e.preventDefault(); setOpen(true); } }}>
          <Icon name="calendar_month" size="sm" />
          <span className={value ? 'datef-val' : 'datef-val muted'}>{value ? fmtDate(value) : t('common.date_placeholder')}</span>
        </button>
        {open && (
          <div ref={popup} id={popupId} role="dialog" className="datef-pop" aria-label={t('common.date_calendar', { label: field.label })}
            onKeyDown={onPopupKey} onBlur={onPopupBlur}>
            {/* weeks start on Monday (the Indian norm) */}
            <DayPicker mode="single" autoFocus showOutsideDays fixedWeeks weekStartsOn={1} today={toDate(today)}
              selected={toDate(value)} defaultMonth={toDate(value) ?? minDate ?? toDate(today)} disabled={disabled} startMonth={minDate} endMonth={maxDate}
              // a click on the chosen day again gives undefined: keep the value, just close
              onSelect={(d) => (d ? pick(toIso(d)) : closeToButton())}
              labels={{ labelPrevious: () => t('common.date_prev_month'), labelNext: () => t('common.date_next_month') }} />
            <div className="datef-foot">
              {!field.required && value ? <button type="button" className="datef-link" onClick={() => pick('')}>{t('common.date_clear')}</button> : <span />}
              <button type="button" className="datef-link" disabled={outOfRange(today)} onClick={() => pick(today)}>{t('common.date_today')}</button>
            </div>
          </div>
        )}
      </div>
    </FieldShell>
  );
}
