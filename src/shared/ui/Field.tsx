'use client';
/* Form fields with the one inline error pattern (look B admin): label (with a visible * and a hidden "required"),
   optional help line, and an error line right under the field (icon + text, .field-err). The control gets
   aria-invalid and aria-describedby = help + error ids. Fields and selects keep radius 16 (only search is a pill).
   Error and help strings come from the caller (t() / msgText()). */
import { forwardRef, useEffect, useId, useRef, useState, type ChangeEvent, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { t } from '@/shared/copy';
import { ToastIcon } from '@/shared/store/toast';
import { Icon } from './Icon';

export interface FieldBase {
  label: string;
  required?: boolean;
  help?: string;
  error?: string;
  /** A non-blocking warning line (e.g. kcal mismatch). */
  warning?: string;
  full?: boolean;
  /** Overrides the generated id (error-summary links target it). */
  id?: string;
  /** Ids of help outside the field (a section's help line), read before the field's own help. */
  describedBy?: string;
}

export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p className="field-err" id={id}>
      <span className="fe-ico" aria-hidden="true"><ToastIcon name="error" /></span>
      <span>{children}</span>
    </p>
  );
}

export function RequiredMark() {
  return <> <span className="req" aria-hidden="true">*</span><span className="sr-only">{t('common.required_mark_sr')}</span></>;
}

/** Ids + aria for a control inside a field. */
export function useFieldIds(f: FieldBase) {
  const gen = useId();
  const id = f.id ?? `f${gen.replace(/:/g, '')}`;
  const helpId = f.help ? `${id}-h` : undefined;
  const errId = f.error ? `${id}-e` : undefined;
  const warnId = f.warning ? `${id}-w` : undefined;
  const describedBy = [f.describedBy, helpId, errId, warnId].filter(Boolean).join(' ') || undefined;
  return { id, helpId, errId, warnId, aria: { id, 'aria-invalid': f.error ? true : undefined, 'aria-describedby': describedBy, 'aria-required': f.required || undefined } };
}

function Shell({ f, ids, children }: { f: FieldBase; ids: ReturnType<typeof useFieldIds>; children: ReactNode }) {
  return (
    <div className={`fld${f.full ? ' full' : ''}`}>
      <label htmlFor={ids.id}>{f.label}{f.required && <RequiredMark />}</label>
      {children}
      {f.help && <p className="help" id={ids.helpId}>{f.help}</p>}
      {f.error && ids.errId && <FieldError id={ids.errId}>{f.error}</FieldError>}
      {f.warning && <p className="field-warn" id={ids.warnId}><Icon name="warning" size="sm" /><span>{f.warning}</span></p>}
    </div>
  );
}

type InputProps = FieldBase & Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'required'>;
export const TextField = forwardRef<HTMLInputElement, InputProps>(function TextField({ label, required, help, error, warning, full, id, describedBy, className, type = 'text', ...rest }, ref) {
  const f = { label, required, help, error, warning, full, id, describedBy };
  const ids = useFieldIds(f);
  return <Shell f={f} ids={ids}><input ref={ref} type={type} className={`in ${className ?? ''}`} {...rest} {...ids.aria} /></Shell>;
});

type AreaProps = FieldBase & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id' | 'required'>;
export const TextAreaField = forwardRef<HTMLTextAreaElement, AreaProps>(function TextAreaField({ label, required, help, error, warning, full = true, id, describedBy, rows = 3, className, ...rest }, ref) {
  const f = { label, required, help, error, warning, full, id, describedBy };
  const ids = useFieldIds(f);
  return <Shell f={f} ids={ids}><textarea ref={ref} rows={rows} className={`in ${className ?? ''}`} {...rest} {...ids.aria} /></Shell>;
});

export interface Option { value: string; label: string }
export interface OptionGroup { label: string; options: Option[] }
type SelectProps = FieldBase & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id' | 'required'> & {
  options: (Option | OptionGroup)[];
  /** First empty option's text (common.choose by default); pass null for no empty option. */
  placeholder?: string | null;
};
export const SelectField = forwardRef<HTMLSelectElement, SelectProps>(function SelectField({ label, required, help, error, warning, full, id, describedBy, options, placeholder, className, ...rest }, ref) {
  const f = { label, required, help, error, warning, full, id, describedBy };
  const ids = useFieldIds(f);
  const innerRef = useRef<HTMLSelectElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [innerVal, setInnerVal] = useState(() => String(rest.defaultValue ?? ''));
  const currentVal = rest.value !== undefined ? String(rest.value) : innerVal;

  const setRefs = (node: HTMLSelectElement | null) => {
    innerRef.current = node;
    if (typeof ref === 'function') ref(node);
    else if (ref) ref.current = node;
  };

  const flat: Option[] = [];
  if (placeholder !== null) flat.push({ value: '', label: placeholder ?? t('common.choose') });
  for (const o of options) {
    if ('options' in o) flat.push(...o.options);
    else flat.push(o);
  }
  const activeOpt = flat.find((o) => o.value === currentVal) ?? flat[0];
  const isPlaceholder = placeholder !== null && currentVal === '';

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); innerRef.current?.focus(); }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const pick = (val: string) => {
    setOpen(false);
    innerRef.current?.focus();
    const sel = innerRef.current;
    if (!sel) return;
    if (rest.value === undefined) setInnerVal(val);
    if (sel.value !== val) {
      sel.value = val;
      rest.onChange?.({ target: sel, currentTarget: sel } as ChangeEvent<HTMLSelectElement>);
    }
  };

  return (
    <Shell f={f} ids={ids}>
      <div className="sel-wrap" ref={wrapRef} data-open={open || undefined}>
        <select
          ref={setRefs}
          className="sel-native"
          {...rest}
          {...ids.aria}
          onKeyDown={(e) => {
            rest.onKeyDown?.(e);
            if (rest.disabled) return;
            if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setOpen(true);
            }
          }}
        >
          {placeholder !== null && <option value="">{placeholder ?? t('common.choose')}</option>}
          {options.map((o) => ('options' in o
            ? <optgroup key={o.label} label={o.label}>{o.options.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</optgroup>
            : <option key={o.value} value={o.value}>{o.label}</option>))}
        </select>
        <div
          aria-hidden="true"
          className={`in sel-btn ${className ?? ''}`}
          data-disabled={rest.disabled || undefined}
          aria-invalid={ids.aria['aria-invalid']}
          onClick={() => {
            if (rest.disabled) return;
            innerRef.current?.focus();
            setOpen((v) => !v);
          }}
        >
          <span className={`sel-val${isPlaceholder ? ' muted' : ''}`}>{activeOpt?.label ?? ''}</span>
          <svg className="sel-chev" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5.5 7.5L10 12l4.5-4.5" />
          </svg>
        </div>
        {open && (
          <div className="sel-menu" role="listbox" aria-label={label}>
            {placeholder !== null && (
              <button
                type="button"
                role="option"
                aria-selected={currentVal === ''}
                className={`sel-opt${currentVal === '' ? ' is-sel' : ''}`}
                onClick={() => pick('')}
              >
                <span>{placeholder ?? t('common.choose')}</span>
                {currentVal === '' && <span className="sel-chk" aria-hidden="true">✓</span>}
              </button>
            )}
            {options.map((o) => ('options' in o ? (
              <div key={o.label} className="sel-group">
                <div className="sel-grp-lbl">{o.label}</div>
                {o.options.map((x) => (
                  <button
                    key={x.value}
                    type="button"
                    role="option"
                    aria-selected={currentVal === x.value}
                    className={`sel-opt${currentVal === x.value ? ' is-sel' : ''}`}
                    onClick={() => pick(x.value)}
                  >
                    <span>{x.label}</span>
                    {currentVal === x.value && <span className="sel-chk" aria-hidden="true">✓</span>}
                  </button>
                ))}
              </div>
            ) : (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={currentVal === o.value}
                className={`sel-opt${currentVal === o.value ? ' is-sel' : ''}`}
                onClick={() => pick(o.value)}
              >
                <span>{o.label}</span>
                {currentVal === o.value && <span className="sel-chk" aria-hidden="true">✓</span>}
              </button>
            )))}
          </div>
        )}
      </div>
    </Shell>
  );
});

/** What a read-only role sees instead of an input: the value, no input chrome, no required mark. */
export function ReadOnlyField({ label, children, full }: { label: string; children?: ReactNode; full?: boolean }) {
  const empty = children == null || children === '';
  return (
    <dl className={`fld ro-fld${full ? ' full' : ''}`}>
      <dt className="lbl">{label}</dt>
      <dd className="ro-val">{empty ? <><span aria-hidden="true">—</span><span className="sr-only">{t('common.none')}</span></> : children}</dd>
    </dl>
  );
}
