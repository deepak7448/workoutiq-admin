'use client';
/* Form fields with the one inline error pattern (look B admin): label (with a visible * and a hidden "required"),
   optional help line, and an error line right under the field (icon + text, .field-err). The control gets
   aria-invalid and aria-describedby = help + error ids. Fields, dropdowns (SelectMenu) and search share the 10px corner.
   Error and help strings come from the caller (t() / msgText()). */
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { t } from '@/shared/copy';
import { ToastIcon } from '@/shared/store/toast';
import { Icon, type IconName, type Tone } from './Icon';
import { NoValue } from './NoValue';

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

/** Label, the control, help, error and warning lines: every field's frame. */
export function FieldShell({ f, ids, children }: { f: FieldBase; ids: ReturnType<typeof useFieldIds>; children: ReactNode }) {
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
  return <FieldShell f={f} ids={ids}><input ref={ref} type={type} className={`in ${className ?? ''}`} {...rest} {...ids.aria} /></FieldShell>;
});

type AreaProps = FieldBase & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id' | 'required'>;
export const TextAreaField = forwardRef<HTMLTextAreaElement, AreaProps>(function TextAreaField({ label, required, help, error, warning, full = true, id, describedBy, rows = 3, className, ...rest }, ref) {
  const f = { label, required, help, error, warning, full, id, describedBy };
  const ids = useFieldIds(f);
  return <FieldShell f={f} ids={ids}><textarea ref={ref} rows={rows} className={`in ${className ?? ''}`} {...rest} {...ids.aria} /></FieldShell>;
});

/** `icon` (with its `tone`) shows before the label in a SelectMenu's button and list (food categories). */
export interface Option { value: string; label: string; icon?: IconName; tone?: Tone }

/** What a read-only role sees instead of an input: the value, no input chrome, no required mark. */
export function ReadOnlyField({ label, children, full }: { label: string; children?: ReactNode; full?: boolean }) {
  const empty = children == null || children === '';
  return (
    <dl className={`fld ro-fld${full ? ' full' : ''}`}>
      <dt className="lbl">{label}</dt>
      <dd className="ro-val">{empty ? <NoValue /> : children}</dd>
    </dl>
  );
}
