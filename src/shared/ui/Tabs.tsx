'use client';
/* Tabs switch between content panels (role tablist, arrow keys move between tabs, Home/End). Underline tabs as the
   GCC dashboards (user 2026-12-24): the selected tab is --text, semibold, with a 2px --accent-edge line; in a card
   head they sit on the head's divider. Tabs can also be links (each tab its own URL), then they are a nav with
   aria-current. */
import { useRef, type KeyboardEvent } from 'react';
import { AppLink } from '@/shared/store/navGuard';
import type { Option } from './Field';
import { Icon, type IconName } from './Icon';

/** A tab: its value, label and an optional icon before the label. */
export type TabItem = Option & { icon?: IconName };

/** Roving focus for a row of tabs: one tab stop; Left/Right, Home and End move focus and select. */
function useRoving(items: Option[], onChange: (v: string) => void) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    const n = items.length;
    const next = e.key === 'ArrowRight';
    const prev = e.key === 'ArrowLeft';
    const to = next ? (i + 1) % n : prev ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    refs.current[to]?.focus();
    onChange(items[to].value);
  };
  return { refs, onKey };
}

export function Tabs({ label, tabs, value, onChange, idPrefix }: { label: string; tabs: TabItem[]; value: string; onChange: (v: string) => void; idPrefix: string }) {
  const { refs, onKey } = useRoving(tabs, onChange);
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((tb, i) => (
        <button key={tb.value} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" className="tab" id={`${idPrefix}-tab-${tb.value}`}
          aria-selected={tb.value === value} aria-controls={`${idPrefix}-panel-${tb.value}`} tabIndex={tb.value === value ? 0 : -1}
          onClick={() => onChange(tb.value)} onKeyDown={(e) => onKey(e, i)}>
          {tb.icon && <Icon name={tb.icon} />}{tb.label}
        </button>
      ))}
    </div>
  );
}

/** The panel for Tabs: role tabpanel labelled by its tab. `hidden` keeps a panel that is costly to rebuild (a 3D
    viewer) mounted while another tab shows. */
export function TabPanel({ idPrefix, value, children }: { idPrefix: string; value: string; children: React.ReactNode }) {
  return <div role="tabpanel" id={`${idPrefix}-panel-${value}`} aria-labelledby={`${idPrefix}-tab-${value}`}>{children}</div>;
}

/** Tabs that are routes (e.g. Anatomy: Versions · Manifest · Mesh-ID mapping, one URL each). */
export function LinkTabs({ label, tabs, current }: { label: string; tabs: (Option & { href: string })[]; current: string }) {
  return (
    <nav aria-label={label}>
      <div className="tabs">
        {tabs.map((tb) => (
          <AppLink key={tb.value} href={tb.href} className="tab" aria-current={tb.value === current ? 'page' : undefined}>{tb.label}</AppLink>
        ))}
      </div>
    </nav>
  );
}

