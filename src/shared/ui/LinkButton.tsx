'use client';
import type { ReactNode } from 'react';
import { AppLink } from '@/shared/store/navGuard';
import { classes, type ButtonVariant } from './Button';
import { Icon, type IconName } from './Icon';

/** A link that looks like a button (navigation, not an action). Never primary: the accent is for actions. */
export function LinkButton({ href, variant = 'secondary', size = 'md', icon, children }: { href: string; variant?: Exclude<ButtonVariant, 'primary'>; size?: 'md' | 'sm'; icon?: IconName; children: ReactNode }) {
  return (
    <AppLink href={href} className={classes(variant, size)}>
      {icon && <Icon name={icon} />}
      {children}
    </AppLink>
  );
}
