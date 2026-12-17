/* One App config card that saves from a form: title, optional help line (id `${id}-help`, for fields to point
   aria-describedby at), the fields, and its Save button (Enter submits). Read-only roles get no button. */
import type { FormEvent, ReactNode } from 'react';
import { Button } from '@/shared/ui/Button';
import { CardTitle } from '@/shared/ui/Card';

export function SettingCard({ id, title, help, saveLabel, edit, onSubmit, children }: {
  id: string; title: string; help?: string; saveLabel: string; edit: boolean; onSubmit: (e: FormEvent) => void; children: ReactNode;
}) {
  return (
    <section className="card" aria-labelledby={`${id}-t`}>
      <CardTitle id={`${id}-t`}>{title}</CardTitle>
      {help && <p className="help help-below" id={`${id}-help`}>{help}</p>}
      <form noValidate onSubmit={onSubmit} className="stack">
        {children}
        {edit && <div className="card-actions"><Button type="submit" icon="check">{saveLabel}</Button></div>}
      </form>
    </section>
  );
}
