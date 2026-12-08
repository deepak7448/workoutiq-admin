'use client';
/* The sticky Save bar at the foot of a form: status line (busy / slow), Cancel and the form's one primary action.
   The content area has scroll-padding-bottom so a focused field never sits under it. */
import type { ReactNode } from 'react';

export function SaveBar({ status, start, children }: { status?: ReactNode; start?: ReactNode; children: ReactNode }) {
  return (
    <div className="save-bar">
      {start}
      {status}
      <span className="sp" />
      {children}
    </div>
  );
}
