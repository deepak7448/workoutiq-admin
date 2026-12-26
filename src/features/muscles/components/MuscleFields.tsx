'use client';
/* The muscle form's three cards (user mockup 2026-12-26): Basic information, Description, Related muscles. Editable,
   or values only for roles without edit. Mesh IDs are always read only (they come from the 3D body's manifest).
   Related muscles are chips named from the manifest, added with a picker that searches the muscle list on the server. */
import type { ReactNode } from 'react';
import { t } from '@/shared/copy';
import type { AdminApi } from '@/shared/lib/api';
import type { ListQuery } from '@/shared/lib/api/types';
import type { MuscleInput } from '@/shared/lib/domain/content';
import { AppLink } from '@/shared/store/navGuard';
import type { Muscle } from '@/shared/types/admin';
import { IconButton } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { ReadOnlyField, type Option, TextAreaField, TextField } from '@/shared/ui/Field';
import { Icon, type IconName } from '@/shared/ui/Icon';
import { SearchPicker } from '@/shared/ui/SearchPicker';
import { muscleName } from '@/shared/anatomy/body';
import { SelectMenuField } from '@/shared/ui/SelectMenu';

/** The form's field ids (the error summary and focus point at them). */
export const fid = (k: string) => `f-${k}`;

const searchMuscles = (api: AdminApi, o: ListQuery) => api.muscles.list(o);

interface Props {
  id: string;
  data: MuscleInput;
  set: <K extends keyof MuscleInput>(k: K, v: MuscleInput[K]) => void;
  errors: Record<string, string>;
  readOnly: boolean;
  groups: Option[];
  meshes: string[];
}

function Section({ id, icon, title, children }: { id: string; icon: IconName; title: string; children: ReactNode }) {
  return (
    <Card className="card-form mu-card" icon={icon} tone="accent" title={title} titleId={`mu-sec-${id}`}>
      <div className="form-grid">{children}</div>
    </Card>
  );
}

export function MuscleFields({ id, data: d, set, errors, readOnly, groups, meshes }: Props) {
  const groupLabel = groups.find((g) => g.value === d.group)?.label ?? d.group;
  const removeRelated = (r: string) => {
    set('related', d.related.filter((x) => x !== r));
    document.getElementById(fid('related'))?.focus();
  };
  return (
    <>
      <Section id="basic" icon="layers" title={t('muscles.sections.basic')}>
        {readOnly ? (
          <>
            <ReadOnlyField label={t('muscles.fields.display_name')}>{d.display_name}</ReadOnlyField>
            <ReadOnlyField label={t('muscles.fields.common_name')}>{d.common_name}</ReadOnlyField>
            <ReadOnlyField label={t('muscles.fields.group')}>{groupLabel}</ReadOnlyField>
          </>
        ) : (
          <>
            <TextField id={fid('display_name')} label={t('muscles.fields.display_name')} placeholder={t('muscles.placeholders.display_name')} required maxLength={80} value={d.display_name} error={errors.display_name} onChange={(e) => set('display_name', e.target.value)} />
            <TextField id={fid('common_name')} label={t('muscles.fields.common_name')} placeholder={t('muscles.placeholders.common_name')} maxLength={80} value={d.common_name} onChange={(e) => set('common_name', e.target.value)} />
            <SelectMenuField id={fid('group')} label={t('muscles.fields.group')} required options={groups} value={d.group} error={errors.group} onChange={(v) => set('group', v)} />
          </>
        )}
        <div className="fld">
          <span className="lbl" id="mesh-l">{t('muscles.fields.mesh_id')}</span>
          <ul className="chips" aria-labelledby="mesh-l">
            {meshes.length ? meshes.map((n) => <li key={n} className="pchip ro mono">{n}</li>) : <li className="muted">{t('common.mesh_none')}</li>}
          </ul>
          <p className="help">{t('muscles.fields.mesh_id_helper')} <AppLink className="lnk" href={`/anatomy?muscle=${encodeURIComponent(id)}`}>{t('muscles.fields.mesh_id_link')}<Icon name="open_in_new" size="sm" /></AppLink></p>
        </div>
      </Section>
      <Section id="description" icon="description" title={t('muscles.sections.description')}>
        {readOnly ? (
          <>
            <ReadOnlyField label={t('muscles.fields.location')} full>{d.location}</ReadOnlyField>
            <ReadOnlyField label={t('muscles.fields.primary_function')} full>{d.primary_function}</ReadOnlyField>
            <ReadOnlyField label={t('muscles.fields.secondary_function')} full>{d.secondary_function}</ReadOnlyField>
          </>
        ) : (
          <>
            <TextAreaField id={fid('location')} label={t('muscles.fields.location')} placeholder={t('muscles.placeholders.location')} required value={d.location} error={errors.location} onChange={(e) => set('location', e.target.value)} />
            <TextAreaField id={fid('primary_function')} label={t('muscles.fields.primary_function')} placeholder={t('muscles.placeholders.primary_function')} required value={d.primary_function} error={errors.primary_function} onChange={(e) => set('primary_function', e.target.value)} />
            <TextAreaField id={fid('secondary_function')} label={t('muscles.fields.secondary_function')} placeholder={t('muscles.placeholders.secondary_function')} value={d.secondary_function} onChange={(e) => set('secondary_function', e.target.value)} />
          </>
        )}
      </Section>
      <Section id="related" icon="link" title={t('muscles.fields.related')}>
        <div className="fld full">
          <ul className="chips" aria-labelledby="mu-sec-related">
            {d.related.length ? d.related.map((r) => (
              <li key={r} className="pchip">
                {muscleName(r)}
                {!readOnly && <IconButton icon="close" label={t('muscles.remove_related', { name: muscleName(r) })} onClick={() => removeRelated(r)} />}
              </li>
            )) : <li className="muted">{t('common.none')}</li>}
          </ul>
        </div>
        {!readOnly && (
          <SearchPicker<Muscle> id={fid('related')} name="pick:muscles" full label={t('muscles.add_related')} placeholder={t('muscles.add_related')}
            error={errors.related} search={searchMuscles} optionKey={(x) => x.id} optionLabel={(x) => x.display_name}
            onPick={(x) => { if (!d.related.includes(x.id)) set('related', [...d.related, x.id]); }} />
        )}
      </Section>
    </>
  );
}
