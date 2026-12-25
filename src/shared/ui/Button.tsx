'use client';
/* Buttons (look B): pill shape.
   - primary: the screen's ONE accent action. Offline it turns secondary and points at the offline banner
     (aria-describedby="offbar-msg"), because changes need a connection.
   - secondary (neutral fill), quiet (hairline ring: Cancel), ghost (text), danger (danger-tinted label on the neutral
     fill: destructive actions are never a red fill).
   Busy state comes from useAction().buttonProps (aria-busy / aria-disabled). An aria-disabled button stays focusable;
   clicks are ignored. Roles that can't do an action don't get the button at all (hidden, not disabled). */
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { useOffline } from '@/shared/hooks/useConnection';
import { Icon, type IconName } from './Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'ghost' | 'danger';
export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-busy' | 'aria-disabled'> {
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  icon?: IconName;
  'aria-busy'?: boolean;
  'aria-disabled'?: boolean;
  children: ReactNode;
}

export function classes(variant: ButtonVariant, size: 'md' | 'sm', extra?: string) {
  return ['btn', `btn-${variant}`, size === 'sm' ? 'btn-sm' : '', extra ?? ''].filter(Boolean).join(' ');
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon, className, children, onClick, type = 'button', ...rest }, ref,
) {
  const offline = useOffline();
  const prim = variant === 'primary';
  const shown: ButtonVariant = prim && offline ? 'secondary' : variant;
  const describedBy = [rest['aria-describedby'], prim && offline ? 'offbar-msg' : ''].filter(Boolean).join(' ') || undefined;
  const disabled = rest['aria-disabled'] === true;
  return (
    <button
      ref={ref}
      type={type}
      {...rest}
      aria-describedby={describedBy}
      data-prim={prim || undefined}
      className={classes(shown, size, className)}
      onClick={(e) => { if (disabled) { e.preventDefault(); return; } onClick?.(e); }}
    >
      {/* Busy: the spinner takes the icon's place (static under reduced motion); the busy text is announced by useAction. */}
      {rest['aria-busy'] ? <i className="spin btn-spin" aria-hidden="true" /> : icon && <Icon name={icon} />}
      {children}
    </button>
  );
});

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: IconName;
  /** Required: the button's accessible name. */
  label: string;
  size?: 'md' | 'lg';
  /** A destructive action: the danger outline, as Button variant="danger". */
  danger?: boolean;
}
export function IconButton({ icon, label, size = 'md', danger, className, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button type={type} aria-label={label} className={['icon-btn', size === 'lg' ? 'lg' : '', danger ? 'danger' : '', className ?? ''].filter(Boolean).join(' ')} {...rest}>
      <Icon name={icon} />
    </button>
  );
}
