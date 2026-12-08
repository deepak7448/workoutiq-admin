'use client';
/* One role of the mapping (Primary / Secondary muscles): the chosen muscles as chips (remove buttons for editors)
   and an Add muscle pick list. Muscles come from the muscle list only: there is no free-text input. */
import { useState } from 'react';
import { t } from '@/shared/copy';
import type { MappingRole } from '@/shared/types/data';
import { Button, IconButton } from '@/shared/ui/Button';
import { SelectField, type OptionGroup } from '@/shared/ui/Field';
import { CardTitle } from '@/shared/ui/Card';
import { addSelectId } from '../lib/rules';

interface Props {
  role: MappingRole;
  ids: string[];
  names: Map<string, string>;
  options: OptionGroup[];
  readOnly: boolean;
  error?: string;
  /** Returns false when the muscle was rejected (the error is shown by the caller). */
  onAdd: (id: string) => boolean;
  onRemove: (id: string) => void;
}

export function RoleCard({ role, ids, names, options, readOnly, error, onAdd, onRemove }: Props) {
  const [pick, setPick] = useState('');
  const [pickErr, setPickErr] = useState(false);
  const headId = `map-${role}-h`;
  const selId = addSelectId(role);
  const label = t(role === 'primary' ? 'mapping.primary_label' : 'mapping.secondary_label');
  // nothing picked: say so at the pick list (as Programs' Add exercise does), never a silent no-op
  const add = () => {
    if (!pick) { setPickErr(true); document.getElementById(selId)?.focus(); return; }
    setPickErr(false);
    if (onAdd(pick)) setPick('');
  };
  return (
    <section className="card role-card" aria-labelledby={headId}>
      <CardTitle id={headId}>{label}</CardTitle>
      <p className="help">{t(role === 'primary' ? 'mapping.primary_helper' : 'mapping.secondary_helper')}</p>
      <ul className="chips" aria-labelledby={headId} data-map-list={role}>
        {ids.length ? ids.map((id) => {
          const name = names.get(id) ?? id;
          return (
            <li key={id} className={readOnly ? 'pchip ro' : 'pchip'}>
              <span className="legend" aria-hidden="true"><i className={role === 'primary' ? 'sw-pri' : 'sw-sec'} /></span>
              {name}
              {!readOnly && <IconButton icon="close" label={t('mapping.remove_muscle', { name })} onClick={() => { onRemove(id); document.getElementById(selId)?.focus(); }} />}
            </li>
          );
        }) : <li className="muted">{t('common.none')}</li>}
      </ul>
      {!readOnly && (
        <div className="toolbar pick-row">
          <SelectField id={selId} label={t('mapping.add_muscle')} placeholder={t('mapping.add_muscle')} options={options} value={pick}
            error={pickErr ? t('mapping.pick_first') : error}
            onChange={(e) => { setPick(e.target.value); setPickErr(false); }} />
          <Button icon="add" aria-label={`${t('mapping.add_muscle')}: ${label}`} onClick={add}>{t('common.add')}</Button>
        </div>
      )}
    </section>
  );
}
