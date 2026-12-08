'use client';
/* Filter chips: toggle buttons (aria-pressed) in a labelled group. A content choice, so a selected chip gets the
   accent ring (selection grammar). `multi` allows several; otherwise one at a time (pressing it again clears). */
import { useId } from 'react';
import { Icon } from './Icon';
import type { Option } from './Field';

export function FilterChips({ label, options, value, onChange, multi = false }: { label: string; options: Option[]; value: string[]; onChange: (v: string[]) => void; multi?: boolean }) {
  const id = useId();
  const toggle = (v: string) => {
    const on = value.includes(v);
    onChange(multi ? (on ? value.filter((x) => x !== v) : [...value, v]) : on ? [] : [v]);
  };
  return (
    <div className="fld">
      <span className="lbl" id={id}>{label}</span>
      <div className="fchips" role="group" aria-labelledby={id}>
        {options.map((o) => {
          const on = value.includes(o.value);
          return (
            <button key={o.value} type="button" className="fchip" aria-pressed={on} onClick={() => toggle(o.value)}>
              {on && <Icon name="check" size="sm" fill />}{o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
