/* A round initials badge next to a person's name (top bar, Users table; large on User details). Decorative: the name
   beside it is the text. */
import { initials } from '@/shared/lib/format';

export function Avatar({ name, size }: { name: string; size?: 'lg' }) {
  return <span className={size === 'lg' ? 'avatar avatar-lg' : 'avatar'} aria-hidden="true">{initials(name)}</span>;
}
