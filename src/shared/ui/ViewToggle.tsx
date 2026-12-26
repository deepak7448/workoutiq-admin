'use client';
/* Two or more ways to show the same content (Exercises: table or cards): icon buttons in one group, the current one
   aria-pressed. A view switch, so the pressed button is neutral (the accent stays for the screen's action). */
import { IconButton } from './Button';
import type { IconName } from './Icon';

export interface ViewOption<V extends string> { value: V; label: string; icon: IconName }

export function ViewToggle<V extends string>({ label, options, value, onChange }: { label: string; options: ViewOption<V>[]; value: V; onChange: (v: V) => void }) {
  return (
    <div className="view-toggle" role="group" aria-label={label}>
      {options.map((o) => (
        <IconButton key={o.value} icon={o.icon} label={o.label} title={o.label} aria-pressed={o.value === value} onClick={() => onChange(o.value)} />
      ))}
    </div>
  );
}
