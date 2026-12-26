'use client';
/* A styled single-choice dropdown (WAI-ARIA "select-only combobox"), so no browser-native popup ever shows.
   The button (role=combobox) keeps focus; the open list's current option is aria-activedescendant.
   Keys: ↓ ↑ Enter Space open (on the chosen option); then ↓ ↑ Home End move, Enter / Space pick, Escape or Tab close;
   typing letters jumps to the next option that starts with them, open or closed. A click outside, a page scroll or
   a resize closes it (useFloatingMenu). A required select that has a value doesn't offer the empty choice; without a
   value it shows the placeholder, which still can't be picked; `placeholder={null}` never offers it either (a value
   that is always set, like rows per page, without the "required" mark). `inlineLabel` shows the field's name inside
   the button before the value (the toolbar filter pill, "Status  All"). `children` replaces the button's content (the
   program schedule's day tiles); SelectMenuField is the labelled form field. */
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { t } from '@/shared/copy';
import { useFloatingMenu } from '@/shared/hooks/useFloatingMenu';
import { FieldShell, useFieldIds, type FieldBase, type Option } from './Field';
import { Icon } from './Icon';

const TYPEAHEAD_RESET_MS = 600;

interface SelectMenuProps {
  id?: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  /** The empty choice's text (common.choose by default); null: no empty choice. */
  placeholder?: string | null;
  required?: boolean;
  className?: string;
  /** The accessible name when there is no <label for> (a tile). */
  'aria-label'?: string;
  /** The open list's name (default: aria-label). */
  listLabel?: string;
  /** The field's name shown inside the button, before the value (toolbar filters). */
  inlineLabel?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
  'aria-required'?: boolean;
  children?: ReactNode;
}

export function SelectMenu({ id, value, options, onChange, placeholder, required, className, listLabel, inlineLabel, children, ...aria }: SelectMenuProps) {
  const listId = `${useId().replace(/:/g, '')}-list`;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const typed = useRef({ text: '', at: 0 });

  const emptyLabel = placeholder ?? t('common.choose');
  const choices: Option[] = required || placeholder === null ? options : [{ value: '', label: emptyLabel }, ...options];
  const chosen = choices.findIndex((o) => o.value === value);
  const current = options.find((o) => o.value === value);
  const shown = current?.label ?? emptyLabel;

  const close = useCallback(() => setOpen(false), []);
  const menu = useFloatingMenu<HTMLUListElement>({ open, close, wrap, trigger: () => button.current, align: 'start' });
  // keep the current option in view in a long list (scrollIntoView is missing in some test DOMs)
  useEffect(() => {
    if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active, listId]);

  const show = (index: number) => {
    setActive(Math.max(0, Math.min(choices.length - 1, index)));
    setOpen(true);
  };
  const pick = (index: number) => {
    const o = choices[index];
    setOpen(false);
    button.current?.focus();
    if (o && o.value !== value) onChange(o.value);
  };
  // the next option (after the current one) whose label starts with what was typed in the last moment
  const typeahead = (key: string) => {
    const now = Date.now();
    const text = now - typed.current.at < TYPEAHEAD_RESET_MS ? typed.current.text + key.toLowerCase() : key.toLowerCase();
    typed.current = { text, at: now };
    const from = open ? active : Math.max(chosen, 0);
    const start = text.length > 1 ? from : from + 1;
    for (let k = 0; k < choices.length; k++) {
      const i = (start + k) % choices.length;
      if (choices[i].label.toLowerCase().startsWith(text)) return show(i);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const key = e.key;
    if (key.length === 1 && key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); typeahead(key); return; }
    if (!open) {
      if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter' || key === ' ') { e.preventDefault(); show(Math.max(chosen, 0)); }
      else if (key === 'Home') { e.preventDefault(); show(0); }
      else if (key === 'End') { e.preventDefault(); show(choices.length - 1); }
      return;
    }
    if (key === 'ArrowDown') { e.preventDefault(); show(active + 1); }
    else if (key === 'ArrowUp') { e.preventDefault(); show(active - 1); }
    else if (key === 'Home') { e.preventDefault(); show(0); }
    else if (key === 'End') { e.preventDefault(); show(choices.length - 1); }
    else if (key === 'Enter' || key === ' ') { e.preventDefault(); pick(active); }
    // stop here so a dialog around it stays open
    else if (key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (key === 'Tab') close();
  };

  return (
    <div className="selm" ref={wrap} data-open={open || undefined}>
      <button ref={button} type="button" id={id} role="combobox" className={className ?? 'in selm-btn'} {...aria}
        aria-required={required || aria['aria-required'] || undefined} aria-haspopup="listbox" aria-expanded={open}
        aria-controls={open ? listId : undefined} aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onClick={() => (open ? close() : show(Math.max(chosen, 0)))} onKeyDown={onKeyDown}>
        {children ?? (
          <>
            {/* aria-hidden: the <label for> already names the button */}
            {inlineLabel && <span className="selm-lbl" aria-hidden="true">{inlineLabel}</span>}
            {current && <OptionIcon option={current} />}
            <span className={value || inlineLabel ? 'selm-val' : 'selm-val muted'}>{shown}</span>
            <Icon name="expand_more" size="sm" className="selm-chev" />
          </>
        )}
      </button>
      {open && (
        // mouse down here keeps focus on the button, so a click picks instead of blurring first
        <ul ref={menu} id={listId} role="listbox" className="selm-list" aria-label={listLabel ?? aria['aria-label']}
          onMouseDown={(e) => e.preventDefault()}>
          {choices.map((o, i) => (
            <li key={o.value} id={`${listId}-${i}`} role="option" aria-selected={o.value === value} data-active={i === active || undefined}
              className="selm-opt" onClick={() => pick(i)} onMouseMove={() => setActive(i)}>
              <span className="selm-opt-l"><OptionIcon option={o} />{o.label}</span>
              {o.value === value && <Icon name="check" size="sm" className="selm-chk" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function OptionIcon({ option }: { option: Option }) {
  if (!option.icon) return null;
  return <span className={`selm-ico tone-${option.tone ?? 'neutral'}`}><Icon name={option.icon} size="sm" /></span>;
}

/** SelectMenu as a form field: label, help and the error line (Field's FieldShell), aria wired as the other fields.
    `filter`: a toolbar filter, its label shown inside the button (the outer label stays for screen readers only). */
export function SelectMenuField({ label, required, help, error, warning, full, id, describedBy, filter, ...menu }: FieldBase & { filter?: boolean } & Omit<SelectMenuProps, 'required' | 'listLabel' | 'inlineLabel' | 'aria-label' | 'aria-invalid' | 'aria-describedby' | 'aria-required' | 'children'>) {
  const f = { label, required, help, error, warning, full, id, describedBy };
  const ids = useFieldIds(f);
  return (
    <FieldShell f={f} ids={ids}>
      <SelectMenu {...menu} id={ids.id} listLabel={label} inlineLabel={filter ? label : undefined} required={required} aria-invalid={ids.aria['aria-invalid']} aria-describedby={ids.aria['aria-describedby']} />
    </FieldShell>
  );
}
