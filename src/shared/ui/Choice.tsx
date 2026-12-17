'use client';
/* Checkboxes, radios and the on/off switch. Native inputs (keyboard + forms for free); groups are fieldsets with a
   legend and the same inline error pattern as fields. */
import { useId, type ReactNode } from 'react';
import { t } from '@/shared/copy';
import { FieldError, RequiredMark, type Option } from './Field';
import { Icon } from './Icon';

export function Checkbox({ label, checked, onChange, disabled }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="ck">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

interface GroupProps {
  legend: string; options: Option[]; required?: boolean; help?: string; error?: string; full?: boolean; scroll?: boolean; id?: string;
  /** Ids of help outside the group (a section's help line), read before the group's own help. */
  describedBy?: string;
}

function Group({ legend, required, help, error, full = true, id, describedBy: outside, children, scroll }: GroupProps & { children: ReactNode }) {
  const gen = useId();
  const fid = id ?? `g${gen.replace(/:/g, '')}`;
  const describedBy = [outside, help ? `${fid}-h` : '', error ? `${fid}-e` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <fieldset className={`fs${full ? ' full' : ''}`} id={fid} tabIndex={-1} aria-invalid={error ? true : undefined} aria-describedby={describedBy}>
      <legend>{legend}{required && <RequiredMark />}</legend>
      <div className={`checks${scroll ? ' checks-scroll' : ''}`}>{children}</div>
      {help && <p className="help" id={`${fid}-h`}>{help}</p>}
      {error && <FieldError id={`${fid}-e`}>{error}</FieldError>}
    </fieldset>
  );
}

export function CheckboxGroup({ value, onChange, ...g }: GroupProps & { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <Group {...g}>
      {g.options.map((o) => (
        <Checkbox key={o.value} label={o.label} checked={value.includes(o.value)}
          onChange={(on) => onChange(on ? [...value, o.value] : value.filter((x) => x !== o.value))} />
      ))}
    </Group>
  );
}

export function RadioGroup({ value, onChange, name, ...g }: GroupProps & { value: string; onChange: (v: string) => void; name?: string }) {
  const gen = useId();
  const nm = name ?? `r${gen.replace(/:/g, '')}`;
  return (
    <Group {...g}>
      {g.options.map((o) => (
        <label key={o.value} className="ck">
          <input type="radio" name={nm} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
          <span>{o.label}</span>
        </label>
      ))}
    </Group>
  );
}

/** On/off setting: a button with role="switch", an icon and the word (On / Off), never colour alone.
    `onToggle` usually opens a confirm step (App config). */
export function Switch({ checked, onToggle, labelledBy, describedBy, disabled, ...rest }: { id?: string; checked: boolean; onToggle: () => void; labelledBy: string; describedBy?: string; disabled?: boolean; 'aria-busy'?: boolean }) {
  return (
    <button type="button" role="switch" className="btn btn-secondary switch" aria-checked={checked} aria-labelledby={`${labelledBy} ${labelledBy}-state`} aria-describedby={describedBy} disabled={disabled} onClick={onToggle} {...rest}>
      <Icon name={checked ? 'toggle_on' : 'toggle_off'} fill={checked} />
      <span id={`${labelledBy}-state`}>{t(checked ? 'config.on' : 'config.off')}</span>
    </button>
  );
}
