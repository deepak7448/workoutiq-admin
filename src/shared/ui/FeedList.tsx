/* A short activity list (Dashboard "Recent changes"): one line per item with its time on the right. Server
   component friendly. */
import type { ReactNode } from 'react';

export interface FeedItem { id: string; text: ReactNode; meta?: ReactNode }

export function FeedList({ items, label }: { items: FeedItem[]; label?: string }) {
  return (
    <ul className="feed" aria-label={label}>
      {items.map((it) => (
        <li key={it.id}>
          <span>{it.text}</span>
          {it.meta != null && <span className="cap mono">{it.meta}</span>}
        </li>
      ))}
    </ul>
  );
}
