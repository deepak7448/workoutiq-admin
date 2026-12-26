'use client';
/* A button that opens a short menu of actions (ARIA menu button pattern): the row ⋯ menu, Import / Export.
   Enter, Space or ↓ opens it on the first item (↑ on the last); ↑ ↓ Home End move; Escape closes and returns focus to
   the button; Tab, a click outside, a scroll or a resize close it. Picking an item closes the menu, puts focus back
   on the button, then runs the item (so a dialog it opens returns focus there).
   The menu is placed and dismissed by useFloatingMenu (right edges aligned). Only actions the role may do are passed
   in: the caller filters them. */
import { useCallback, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useFloatingMenu } from '@/shared/hooks/useFloatingMenu';
import { Button, IconButton } from './Button';
import { Icon, type IconName } from './Icon';

/** `checked` makes the item one of a set of choices (menuitemradio): the current one is ticked and says so. */
export interface MenuItem { id: string; label: string; icon?: IconName; danger?: boolean; checked?: boolean; onSelect: () => void }

export function MenuButton({ label, icon, items, iconOnly = false }: {
  /** The button's text (or its accessible name and tooltip when iconOnly). */
  label: string;
  icon: IconName;
  items: MenuItem[];
  iconOnly?: boolean;
}) {
  const id = useId().replace(/:/g, '');
  const [open, setOpen] = useState<'first' | 'last' | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = () => wrap.current?.querySelector<HTMLButtonElement>('[aria-haspopup]');
  const entries = () => Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]') ?? []);

  const close = useCallback(() => setOpen(null), []);
  const menu = useFloatingMenu<HTMLUListElement>({ open: Boolean(open), close, wrap, trigger, align: 'end' });
  // focus the first (or last) item once the menu is in the page (after useFloatingMenu placed it)
  useLayoutEffect(() => {
    const all = menu.current?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]');
    if (!open || !all?.length) return;
    (open === 'first' ? all[0] : all[all.length - 1]).focus();
  }, [open, menu]);

  const closeToButton = () => { setOpen(null); trigger()?.focus(); };

  const onTriggerKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(e.key === 'ArrowDown' ? 'first' : 'last');
    }
  };

  const onMenuKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const all = entries();
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const focusAt = (i: number) => { e.preventDefault(); all[(i + all.length) % all.length]?.focus(); };
    if (e.key === 'ArrowDown') focusAt(at + 1);
    else if (e.key === 'ArrowUp') focusAt(at - 1);
    else if (e.key === 'Home') focusAt(0);
    else if (e.key === 'End') focusAt(all.length - 1);
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeToButton(); }
    else if (e.key === 'Tab') setOpen(null);
  };

  const triggerProps = {
    'aria-haspopup': 'menu' as const,
    'aria-expanded': Boolean(open),
    'aria-controls': open ? `${id}-menu` : undefined,
    onClick: () => setOpen((o) => (o ? null : 'first')),
    onKeyDown: onTriggerKey,
  };
  if (!items.length) return null;
  return (
    <div className="menu-wrap" ref={wrap}>
      {iconOnly
        ? <IconButton icon={icon} label={label} title={label} {...triggerProps} />
        : <Button icon={icon} {...triggerProps}>{label}<Icon name="expand_more" size="sm" /></Button>}
      {open && (
        <ul ref={menu} id={`${id}-menu`} role="menu" aria-label={label} className="menu" onKeyDown={onMenuKey}>
          {items.map((it) => (
            <li key={it.id} role="none">
              <button type="button" role={it.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={it.checked} tabIndex={-1}
                className={`menu-item${it.danger ? ' danger' : ''}`} onClick={() => { closeToButton(); it.onSelect(); }}>
                {it.icon && <Icon name={it.icon} />}<span>{it.label}</span>
                {it.checked && <Icon name="check" className="menu-check" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
