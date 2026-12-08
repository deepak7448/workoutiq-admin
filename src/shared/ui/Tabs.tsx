'use client';
/* Tabs switch between content panels (role tablist, arrow keys move between tabs, Home/End). A value choice that
   doesn't swap panels is a SegmentedControl (radiogroup). Both use the neutral segment look: view switches are
   never the accent. Tabs can also be links (each tab its own URL), then they are a nav with aria-current. */
import { useRef, type KeyboardEvent } from 'react';
import { AppLink } from '@/shared/store/navGuard';
import type { Option } from './Field';

/** Roving focus for a row of single-select buttons (tabs, radios): one tab stop; arrows (and Up/Down for radios),
    Home and End move focus and select. */
function useRoving(items: Option[], onChange: (v: string) => void, vertical: boolean) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    const n = items.length;
    const next = e.key === 'ArrowRight' || (vertical && e.key === 'ArrowDown');
    const prev = e.key === 'ArrowLeft' || (vertical && e.key === 'ArrowUp');
    const to = next ? (i + 1) % n : prev ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    refs.current[to]?.focus();
    onChange(items[to].value);
  };
  return { refs, onKey };
}

export function Tabs({ label, tabs, value, onChange, idPrefix }: { label: string; tabs: Option[]; value: string; onChange: (v: string) => void; idPrefix: string }) {
  const { refs, onKey } = useRoving(tabs, onChange, false);
  return (
    <div className="seg tabs" role="tablist" aria-label={label}>
      {tabs.map((tb, i) => (
        <button key={tb.value} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" id={`${idPrefix}-tab-${tb.value}`}
          aria-selected={tb.value === value} aria-controls={`${idPrefix}-panel-${tb.value}`} tabIndex={tb.value === value ? 0 : -1}
          onClick={() => onChange(tb.value)} onKeyDown={(e) => onKey(e, i)}>
          {tb.label}
        </button>
      ))}
    </div>
  );
}

/** The panel for Tabs: role tabpanel labelled by its tab. */
export function TabPanel({ idPrefix, value, children }: { idPrefix: string; value: string; children: React.ReactNode }) {
  return <div role="tabpanel" id={`${idPrefix}-panel-${value}`} aria-labelledby={`${idPrefix}-tab-${value}`}>{children}</div>;
}

/** Tabs that are routes (e.g. Anatomy: Versions · Manifest · Mesh-ID mapping, one URL each). */
export function LinkTabs({ label, tabs, current }: { label: string; tabs: (Option & { href: string })[]; current: string }) {
  return (
    <nav aria-label={label}>
      <div className="seg tabs">
        {tabs.map((tb) => (
          <AppLink key={tb.value} href={tb.href} className="seg-link" aria-current={tb.value === current ? 'page' : undefined}>{tb.label}</AppLink>
        ))}
      </div>
    </nav>
  );
}

/** A value choice (radiogroup): one tab stop (the checked radio, or the first when none is), arrow keys move and select. */
export function SegmentedControl({ label, options, value, onChange }: { label: string; options: Option[]; value: string; onChange: (v: string) => void }) {
  const { refs, onKey } = useRoving(options, onChange, true);
  const hasChecked = options.some((o) => o.value === value);
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o, i) => (
        <button key={o.value} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={o.value === value}
          tabIndex={o.value === value || (!hasChecked && i === 0) ? 0 : -1} onClick={() => onChange(o.value)} onKeyDown={(e) => onKey(e, i)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
