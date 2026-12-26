'use client';
/* One role of the mapping (Primary / Secondary muscles), a section of the left card headed like the Edit muscle
   page's cards (accent icon tile): the chosen muscles as chips (remove buttons for editors) and an Add muscle picker
   that searches the muscle list on the server. There is no free-text value: only a picked muscle is added, and the
   editor checks it against the 3D body's manifest. */
import { t } from '@/shared/copy';
import { muscleName } from '@/shared/anatomy/body';
import type { AdminApi } from '@/shared/lib/api';
import type { ListQuery } from '@/shared/lib/api/types';
import type { Muscle } from '@/shared/types/admin';
import type { MappingRole } from '@/shared/types/data';
import { IconButton } from '@/shared/ui/Button';
import { CardHead } from '@/shared/ui/Card';
import { SearchPicker } from '@/shared/ui/SearchPicker';
import { addPickerId, roleLabel } from '../lib/rules';

interface Props {
  role: MappingRole;
  ids: string[];
  readOnly: boolean;
  error?: string;
  onAdd: (id: string) => void;
  onRemove: (id: string) => void;
}

const searchMuscles = (api: AdminApi, o: ListQuery) => api.muscles.list(o);

export function RoleSection({ role, ids, readOnly, error, onAdd, onRemove }: Props) {
  const headId = `map-${role}-h`;
  const pickerId = addPickerId(role);
  const label = roleLabel(role);
  return (
    <section className="map-role" aria-labelledby={headId}>
      <CardHead icon={role === 'primary' ? 'bolt' : 'layers'} tone="accent" title={label} titleId={headId}
        lead={t(role === 'primary' ? 'mapping.primary_helper' : 'mapping.secondary_helper')} />
      <ul className="chips" aria-labelledby={headId} data-map-list={role}>
        {ids.length ? ids.map((id) => {
          const name = muscleName(id);
          return (
            <li key={id} className={readOnly ? 'pchip ro' : 'pchip'}>
              <span className="legend" aria-hidden="true"><i className={role === 'primary' ? 'sw-pri' : 'sw-sec'} /></span>
              {name}
              {!readOnly && <IconButton icon="close" label={t('mapping.remove_muscle', { name })} onClick={() => { onRemove(id); document.getElementById(pickerId)?.focus(); }} />}
            </li>
          );
        }) : <li className="muted">{t('common.none')}</li>}
      </ul>
      {!readOnly && (
        <SearchPicker<Muscle> id={pickerId} name="pick:muscles" full label={`${t('mapping.add_muscle')}: ${label}`} placeholder={t('mapping.add_muscle')}
          error={error} search={searchMuscles} optionKey={(m) => m.id} optionLabel={(m) => m.display_name} onPick={(m) => onAdd(m.id)} />
      )}
    </section>
  );
}
