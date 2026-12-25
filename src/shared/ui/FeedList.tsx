/* A short activity list (Dashboard "Recent changes", user mockup 2026-12-24): each item is its own row box with an
   optional tinted icon square for its kind, its time (calendar icon) and a tag on the right. Server component friendly. */
import type { ReactNode } from 'react';
import { Icon, IconTile, type IconName, type Tone } from './Icon';

export interface FeedItem { id: string; text: ReactNode; meta?: ReactNode; icon?: IconName; tone?: Tone; tag?: ReactNode }

export function FeedList({ items, label }: { items: FeedItem[]; label?: string }) {
  return (
    <ul className="feed" aria-label={label}>
      {items.map((it) => (
        <li key={it.id}>
          {it.icon && <IconTile name={it.icon} tone={it.tone ?? 'neutral'} />}
          <span className="feed-text">{it.text}</span>
          {it.meta != null && <span className="feed-meta"><Icon name="calendar_month" size="sm" />{it.meta}</span>}
          {it.tag}
        </li>
      ))}
    </ul>
  );
}
