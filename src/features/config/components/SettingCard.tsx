/* One App config card that saves from a form: a head (icon tile, title, optional help line with id `${id}-help` for
   fields to point aria-describedby at, and the card's own "Save changes"), then the fields. Enter submits.
   Read-only roles get no button. */
import type { FormEvent, ReactNode } from 'react';
import { t } from '@/shared/copy';
import { Button } from '@/shared/ui/Button';
import { CardHead } from '@/shared/ui/Card';
import type { IconName } from '@/shared/ui/Icon';

export function SettingCard({ id, icon, title, help, edit, onSubmit, children }: {
  id: string; icon: IconName; title: string; help?: string; edit: boolean; onSubmit: (e: FormEvent) => void; children: ReactNode;
}) {
  const titleId = `${id}-t`;
  // Every card has a "Save changes": the card title in its description says which one this is.
  const save = edit && <Button type="submit" variant="primary" icon="save" aria-describedby={titleId}>{t('common.save_changes')}</Button>;
  return (
    <section className="card cfg-card" aria-labelledby={titleId}>
      <form noValidate onSubmit={onSubmit}>
        <CardHead titleId={titleId} title={title} icon={icon} lead={help} leadId={help ? `${id}-help` : undefined} actions={save} />
        <div className="stack">{children}</div>
      </form>
    </section>
  );
}
