/* One card per list, as the GCC tables: an optional head (CardHead: title, lead, actions), the toolbar (search,
   filters, Clear filters) on a divider, then the table, its empty / loading / error state and the pager flush inside.
   In the toolbar the field labels move into their controls (the select shows "Category  All"; search keeps its icon
   and placeholder) and stay the controls' programmatic labels (styles/tables.css `.tpanel-bar`). */
import type { ReactNode } from 'react';

/** With `head`, the panel is a section named by `labelledBy` (the head's title id). */
export function TablePanel({ head, labelledBy, toolbar, children }: { head?: ReactNode; labelledBy?: string; toolbar?: ReactNode; children: ReactNode }) {
  const body = (
    <>
      {head}
      {toolbar && <div className="toolbar tpanel-bar">{toolbar}</div>}
      {children}
    </>
  );
  return head ? <section className="tpanel" aria-labelledby={labelledBy}>{body}</section> : <div className="tpanel">{body}</div>;
}
