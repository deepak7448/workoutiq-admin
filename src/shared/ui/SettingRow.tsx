/* One setting in a settings card (App config): name + help on the left, its control on the right, hairline between
   rows. The control gets the ids to point aria-labelledby / aria-describedby at (Switch labelledBy / describedBy). */
import type { ReactNode } from 'react';

export function SettingRow({ id, label, help, children }: { id: string; label: string; help?: string; children: (ids: { labelId: string; helpId?: string }) => ReactNode }) {
  const labelId = `${id}-lbl`;
  const helpId = help ? `${id}-help` : undefined;
  return (
    <div className="setting-row">
      <div>
        <p className="h3" id={labelId}>{label}</p>
        {help && <p className="help" id={helpId}>{help}</p>}
      </div>
      <div className="setting-ctl">{children({ labelId, helpId })}</div>
    </div>
  );
}
