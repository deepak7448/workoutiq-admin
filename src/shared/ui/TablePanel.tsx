/* One card per list, as the GCC tables: the toolbar (search, filters, Clear filters) on a divider, then the table,
   its empty / loading / error state and the pager flush inside. In the toolbar the field labels move into their
   controls (the select shows "Category  All"; search keeps its icon and placeholder) and stay the controls'
   programmatic labels (styles/tables.css `.tpanel-bar`). */
import type { ReactNode } from 'react';

export function TablePanel({ toolbar, children }: { toolbar?: ReactNode; children: ReactNode }) {
  return (
    <div className="tpanel">
      {toolbar && <div className="toolbar tpanel-bar">{toolbar}</div>}
      {children}
    </div>
  );
}
