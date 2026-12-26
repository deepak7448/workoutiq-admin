'use client';
/* An ordered list of short texts (exercise steps, mistakes, safety notes): one textarea per item with a number, a
   remove button per item and an Add button. A fieldset with a legend and the inline error pattern; item errors sit
   under their item. Read-only roles get ReadOnlyList (the values as a list, no inputs). */
import { useRef } from 'react';
import { FieldError, ReadOnlyField, RequiredMark } from './Field';
import { Button, IconButton } from './Button';

export interface ListFieldProps {
  /** Fieldset id (error-summary target); items get `${id}-${i}`. */
  id: string;
  legend: string;
  /** Hint shown in an empty item. */
  placeholder: string;
  value: string[];
  onChange: (v: string[]) => void;
  addLabel: string;
  removeLabel: (n: number) => string;
  required?: boolean;
  error?: string;
  itemErrors?: Record<number, string>;
}

export function ListField({ id, legend, placeholder, value, onChange, addLabel, removeLabel, required, error, itemErrors = {} }: ListFieldProps) {
  const addRef = useRef<HTMLButtonElement>(null);
  const errId = `${id}-e`;
  return (
    <fieldset className="fs full" id={id} tabIndex={-1} aria-invalid={error ? true : undefined} aria-describedby={error ? errId : undefined}>
      <legend>{legend}{required && <RequiredMark />}</legend>
      <div className="listed">
        {value.map((s, i) => {
          const iid = `${id}-${i}`;
          const ie = itemErrors[i];
          return (
            // index keys: the list is controlled and items have no identity of their own
            <div key={i}>
              <div className="li">
                <span className="n" aria-hidden="true">{i + 1}</span>
                <textarea id={iid} className="in" rows={1} value={s} placeholder={placeholder} aria-label={`${legend} ${i + 1}`}
                  aria-invalid={ie ? true : undefined} aria-describedby={ie ? `${iid}-e` : undefined}
                  onChange={(e) => onChange(value.map((x, j) => (j === i ? e.target.value : x)))} />
                <IconButton icon="close" label={removeLabel(i + 1)} onClick={() => { onChange(value.filter((_, j) => j !== i)); addRef.current?.focus(); }} />
              </div>
              {ie && <FieldError id={`${iid}-e`}>{ie}</FieldError>}
            </div>
          );
        })}
      </div>
      <div className="listed-add">
        <Button ref={addRef} size="sm" icon="add" onClick={() => onChange([...value, ''])}>{addLabel}</Button>
      </div>
      {error && <FieldError id={errId}>{error}</FieldError>}
    </fieldset>
  );
}

/** Read-only list. Ordered (the default, as the prototype: steps, mistakes and safety are numbered) renders a
    numbered <ol>; ordered={false} a bulleted <ul>. */
export function ReadOnlyList({ label, value, ordered = true }: { label: string; value: string[]; ordered?: boolean }) {
  const items = value.filter((s) => s.trim());
  const L = ordered ? 'ol' : 'ul';
  return (
    <ReadOnlyField label={label} full>
      {items.length ? <L className={ordered ? 'ro-list ro-num' : 'ro-list ro-bul'}>{items.map((s, i) => <li key={i}>{s}</li>)}</L> : null}
    </ReadOnlyField>
  );
}
