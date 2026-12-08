'use client';
import { AppLink } from '@/shared/store/navGuard';
import { Icon } from '@/shared/ui/Icon';

export interface Crumb { label: string; href?: string }

/** Trail to the current page; the last item is the current page (aria-current, not a link). The nearest linked
    parent shows a back arrow: it is the frame's Back affordance, without a second link to the same place. */
export function Breadcrumbs({ items, label }: { items: Crumb[]; label: string }) {
  let back = -1;
  for (let i = items.length - 2; i >= 0; i--) if (items[i].href) { back = i; break; }
  return (
    <nav className="crumbs" aria-label={label}>
      <ol>
        {items.map((c, i) => (
          <li key={`${c.label}-${i}`}>
            {c.href && i < items.length - 1
              ? <AppLink href={c.href} className={i === back ? 'crumb-back' : undefined}>{i === back && <Icon name="arrow_back" size="sm" />}{c.label}</AppLink>
              : <span aria-current="page">{c.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
