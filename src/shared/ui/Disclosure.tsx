/* A collapsible section ("Required columns (18)"): native <details>/<summary>, so the keyboard, the open state and
   screen readers work without script. Closed by default. */
import type { ReactNode } from 'react';
import { Icon } from './Icon';

export function Disclosure({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="disclosure">
      <summary>{summary}<Icon name="expand_more" /></summary>
      <div className="disclosure-body">{children}</div>
    </details>
  );
}
