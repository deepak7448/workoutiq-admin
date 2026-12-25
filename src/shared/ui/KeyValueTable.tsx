/* A two-column details table (label | value), as on User details and Report: each label is a row header, so a
   screen reader reads "Email, diya.r@example.com". Server component friendly. */
import type { ReactNode } from 'react';

export interface KeyValueRow { id: string; label: string; value: ReactNode }

export function KeyValueTable({ rows, label }: { rows: KeyValueRow[]; label?: string }) {
  return (
    <div className="tbl-wrap kv-wrap">
      <table className="tbl kv" aria-label={label}>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <th scope="row">{r.label}</th>
              <td>{r.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
