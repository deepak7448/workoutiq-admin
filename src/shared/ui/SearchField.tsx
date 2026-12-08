'use client';
/* The pill search field of list toolbars. Labelled (visible label); the list filters on the debounced value
   (useDebounced) and announces the result count (useAnnounce). */
import { useId } from 'react';
import { Icon } from './Icon';

export function SearchField({ label, placeholder, value, onChange, id, minWidth = 260 }: { label: string; placeholder?: string; value: string; onChange: (v: string) => void; id?: string; minWidth?: number }) {
  const gen = useId();
  const fid = id ?? `s${gen.replace(/:/g, '')}`;
  return (
    <div className="fld" style={{ minWidth }}>
      <label htmlFor={fid}>{label}</label>
      <div className="search">
        <Icon name="search" />
        <input id={fid} className="in" type="search" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" />
      </div>
    </div>
  );
}
