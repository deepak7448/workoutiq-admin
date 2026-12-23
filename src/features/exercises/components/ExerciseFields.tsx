'use client';
/* The exercise form's fields (prototype 3a / 3b), editable or read-only (roles without edit see values, not inputs). */
import { useMemo, type ReactNode } from 'react';
import { t } from '@/shared/copy';
import { slugify, type ExerciseInput } from '@/shared/lib/domain/content';
import { human } from '@/shared/lib/format';
import type { Lookups } from '@/shared/lib/api/types';
import { AppLink } from '@/shared/store/navGuard';
import { CheckboxGroup, RadioGroup } from '@/shared/ui/Choice';
import { ReadOnlyField, SelectField, TextAreaField, TextField } from '@/shared/ui/Field';
import { ListField, ReadOnlyList } from '@/shared/ui/ListField';
import { fieldId, itemErrors } from '@/shared/lib/fieldPaths';
import { categoryOptions, difficultyOptions, equipmentOptions, mediaSummary, typeOptions } from '../lib/options';
import type { ExerciseDetail } from '../lib/load';

interface Props {
  data: ExerciseInput;
  set: <K extends keyof ExerciseInput>(k: K, v: ExerciseInput[K]) => void;
  errors: Record<string, string>;
  readOnly: boolean;
  detail: ExerciseDetail;
  /** New exercise: the slug follows the name until the slug is edited. */
  slugFollows: boolean;
  onSlugEdited: () => void;
}

const LISTS = [
  { name: 'movement_steps', label: 'exercises.fields.movement_steps', add: 'exercises.fields.add_step', remove: 'exercises.fields.remove_step', req: true },
  { name: 'common_mistakes', label: 'exercises.fields.common_mistakes', add: 'exercises.fields.add_mistake', remove: 'exercises.fields.remove_mistake', req: false },
  { name: 'safety', label: 'exercises.fields.safety', add: 'exercises.fields.add_safety', remove: 'exercises.fields.remove_safety', req: true },
] as const;

export function ExerciseFields({ data, set, errors, readOnly, detail, slugFollows, onSlugEdited }: Props) {
  const { lookups, exercise } = detail;
  const opts = useMemo(() => ({ cat: categoryOptions(lookups), eq: equipmentOptions(lookups), diff: difficultyOptions(), type: typeOptions() }), [lookups]);
  const links = <LinkedFacts detail={detail} />;
  if (readOnly) return <ReadOnly id={exercise?.id} data={data} lookups={lookups} links={links} />;
  const list = (l: (typeof LISTS)[number]) => (
    <ListField id={fieldId(l.name)} legend={t(l.label)} value={data[l.name]} onChange={(v) => set(l.name, v)} addLabel={t(l.add)}
      removeLabel={(n) => t(l.remove, { n })} required={l.req} error={errors[l.name]} itemErrors={itemErrors(errors, l.name)} />
  );
  return (
    <div className="form-grid">
      <TextField id={fieldId('name')} label={t('exercises.fields.name')} required value={data.name} error={errors.name} maxLength={120}
        onChange={(e) => { set('name', e.target.value); if (slugFollows) set('slug', slugify(e.target.value)); }} />
      <TextField id={fieldId('slug')} label={t('exercises.fields.slug')} required help={t('exercises.fields.slug_helper')} value={data.slug} error={errors.slug} maxLength={80}
        onChange={(e) => { set('slug', e.target.value); onSlugEdited(); }} />
      <TextField id={fieldId('id')} label={t('exercises.fields.id')} help={t('exercises.fields.id_helper')} value={exercise?.id ?? ''} readOnly />
      <SelectField id={fieldId('category')} label={t('exercises.fields.category')} required options={opts.cat} value={data.category} error={errors.category} onChange={(e) => set('category', e.target.value)} />
      <SelectField id={fieldId('difficulty')} label={t('exercises.fields.difficulty')} required options={opts.diff} value={data.difficulty} error={errors.difficulty}
        onChange={(e) => set('difficulty', e.target.value as ExerciseInput['difficulty'])} />
      <SelectField id={fieldId('exercise_type')} label={t('exercises.fields.exercise_type')} required options={opts.type} value={data.exercise_type} error={errors.exercise_type}
        onChange={(e) => set('exercise_type', e.target.value as ExerciseInput['exercise_type'])} />
      <TextAreaField id={fieldId('description')} label={t('exercises.fields.description')} required help={t('exercises.fields.description_helper')} value={data.description} error={errors.description}
        onChange={(e) => set('description', e.target.value)} />
      <CheckboxGroup id={fieldId('equipment_ids')} legend={t('exercises.fields.equipment_ids')} required options={opts.eq} value={data.equipment_ids} error={errors.equipment_ids}
        onChange={(v) => set('equipment_ids', v)} />
      <RadioGroup legend={t('exercises.fields.equipment_match')} value={data.equipment_match} onChange={(v) => set('equipment_match', v === 'any' ? 'any' : 'all')}
        options={[{ value: 'all', label: t('exercises.fields.equipment_match_all') }, { value: 'any', label: t('exercises.fields.equipment_match_any') }]} />
      <TextField id={fieldId('unlisted_equipment')} label={t('exercises.fields.unlisted_equipment')} help={t('exercises.fields.unlisted_equipment_helper')} value={data.unlisted_equipment}
        onChange={(e) => set('unlisted_equipment', e.target.value)} />
      <TextAreaField id={fieldId('starting_position')} label={t('exercises.fields.starting_position')} required value={data.starting_position} error={errors.starting_position}
        onChange={(e) => set('starting_position', e.target.value)} />
      {list(LISTS[0])}
      <TextAreaField id={fieldId('breathing')} label={t('exercises.fields.breathing')} required rows={2} value={data.breathing} error={errors.breathing} onChange={(e) => set('breathing', e.target.value)} />
      {list(LISTS[1])}
      {list(LISTS[2])}
      <div className="full form-grid-3">
        <TextField id={fieldId('recommended_sets')} label={t('exercises.fields.recommended_sets')} required value={data.recommended_sets} error={errors.recommended_sets} onChange={(e) => set('recommended_sets', e.target.value)} />
        <TextField id={fieldId('recommended_reps')} label={t('exercises.fields.recommended_reps')} required value={data.recommended_reps} error={errors.recommended_reps} onChange={(e) => set('recommended_reps', e.target.value)} />
        <TextField id={fieldId('recommended_rest')} label={t('exercises.fields.recommended_rest')} required value={data.recommended_rest} error={errors.recommended_rest} onChange={(e) => set('recommended_rest', e.target.value)} />
      </div>
      {links}
    </div>
  );
}

/** Primary muscles and media: facts kept elsewhere, with links to where they are edited. */
function LinkedFacts({ detail }: { detail: ExerciseDetail }) {
  const e = detail.exercise;
  return (
    <>
      <ReadOnlyField label={t('mapping.primary_label')} full>
        {detail.primaryNames.length ? detail.primaryNames.join(', ') : t('common.none')}
        {e && <> · <AppLink className="lnk" href={`/mapping/${e.id}`}>{t('nav.mapping')}</AppLink></>}
      </ReadOnlyField>
      <ReadOnlyField label={t('exercises.fields.media_status')} full>
        {e ? mediaSummary(detail.media ?? undefined) : t('exercises.fields.media_pending')}
        {e && <> · <AppLink className="lnk" href={`/media/${e.id}`}>{t('exercises.fields.media_link')}</AppLink></>}
      </ReadOnlyField>
    </>
  );
}

function ReadOnly({ id, data, lookups, links }: { id?: string; data: ExerciseInput; lookups: Lookups; links: ReactNode }) {
  const eq = useMemo(() => new Map(lookups.equipment.map((q) => [q.id, q.display_name])), [lookups.equipment]);
  return (
    <div className="form-grid">
      <ReadOnlyField label={t('exercises.fields.name')}>{data.name}</ReadOnlyField>
      <ReadOnlyField label={t('exercises.fields.slug')}>{data.slug}</ReadOnlyField>
      {id && <ReadOnlyField label={t('exercises.fields.id')}><span className="mono">{id}</span></ReadOnlyField>}
      <ReadOnlyField label={t('exercises.fields.category')}>{human(data.category)}</ReadOnlyField>
      <ReadOnlyField label={t('exercises.fields.difficulty')}>{human(data.difficulty)}</ReadOnlyField>
      <ReadOnlyField label={t('exercises.fields.exercise_type')}>{human(data.exercise_type)}</ReadOnlyField>
      <ReadOnlyField label={t('exercises.fields.equipment_ids')}>{data.equipment_ids.map((id) => eq.get(id) ?? id).join(', ')}</ReadOnlyField>
      <ReadOnlyField label={t('exercises.fields.equipment_match')}>{t(data.equipment_match === 'any' ? 'exercises.fields.equipment_match_any' : 'exercises.fields.equipment_match_all')}</ReadOnlyField>
      <ReadOnlyField label={t('exercises.fields.unlisted_equipment')}>{data.unlisted_equipment}</ReadOnlyField>
      <ReadOnlyField label={t('exercises.fields.description')} full>{data.description}</ReadOnlyField>
      <ReadOnlyField label={t('exercises.fields.starting_position')} full>{data.starting_position}</ReadOnlyField>
      <ReadOnlyList label={t('exercises.fields.movement_steps')} value={data.movement_steps} />
      <ReadOnlyField label={t('exercises.fields.breathing')} full>{data.breathing}</ReadOnlyField>
      <ReadOnlyList label={t('exercises.fields.common_mistakes')} value={data.common_mistakes} />
      <ReadOnlyList label={t('exercises.fields.safety')} value={data.safety} />
      <div className="full form-grid-3">
        <ReadOnlyField label={t('exercises.fields.recommended_sets')}>{data.recommended_sets}</ReadOnlyField>
        <ReadOnlyField label={t('exercises.fields.recommended_reps')}>{data.recommended_reps}</ReadOnlyField>
        <ReadOnlyField label={t('exercises.fields.recommended_rest')}>{data.recommended_rest}</ReadOnlyField>
      </div>
      {links}
    </div>
  );
}
