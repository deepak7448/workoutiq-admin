'use client';
/* The exercise form's fields in four section cards (user mockup 2026-12-25): Basic information, Equipment,
   Instructions & guidance, Sets & reps. Editable, or read-only for roles without edit (values, not inputs). */
import { useMemo, type ReactNode } from 'react';
import { t, tk } from '@/shared/copy';
import { ID_MAX, SLUG_MAX, slugify, type ExerciseInput } from '@/shared/lib/domain/content';
import { human } from '@/shared/lib/format';
import type { Lookups } from '@/shared/lib/api/types';
import { Card } from '@/shared/ui/Card';
import { CheckboxGroup, RadioGroup } from '@/shared/ui/Choice';
import { ReadOnlyField, TextAreaField, TextField } from '@/shared/ui/Field';
import { ListField, ReadOnlyList } from '@/shared/ui/ListField';
import { fieldId, itemErrors } from '@/shared/lib/fieldPaths';
import type { IconName } from '@/shared/ui/Icon';
import { SelectMenuField } from '@/shared/ui/SelectMenu';
import { categoryOptions, difficultyOptions, equipmentOptions, typeOptions } from '../lib/options';
import type { ExerciseDetail } from '../lib/load';

interface Props {
  data: ExerciseInput;
  set: <K extends keyof ExerciseInput>(k: K, v: ExerciseInput[K]) => void;
  errors: Record<string, string>;
  readOnly: boolean;
  detail: ExerciseDetail;
  /** The slug follows the name until someone types in the slug field; emptying it makes it follow again. */
  slugFollows: boolean;
  onSlugEdited: (edited: boolean) => void;
}

const LISTS = [
  { name: 'movement_steps', label: 'exercises.fields.movement_steps', add: 'exercises.fields.add_step', remove: 'exercises.fields.remove_step', req: true },
  { name: 'common_mistakes', label: 'exercises.fields.common_mistakes', add: 'exercises.fields.add_mistake', remove: 'exercises.fields.remove_mistake', req: false },
  { name: 'safety', label: 'exercises.fields.safety', add: 'exercises.fields.add_safety', remove: 'exercises.fields.remove_safety', req: true },
] as const;

/** One section card: a small icon and the title in its head, the fields in a two-column grid. */
function Section({ id, icon, title, children }: { id: string; icon: IconName; title: string; children: ReactNode }) {
  return (
    <Card className="card-form" icon={icon} tone="neutral" title={title} titleId={`ex-sec-${id}`}>
      <div className="form-grid">{children}</div>
    </Card>
  );
}

export function ExerciseFields({ data, set, errors, readOnly, detail, slugFollows, onSlugEdited }: Props) {
  const { lookups, exercise } = detail;
  const opts = useMemo(() => ({ cat: categoryOptions(lookups), eq: equipmentOptions(lookups), diff: difficultyOptions(), type: typeOptions() }), [lookups]);
  if (readOnly) return <ReadOnly id={exercise?.id} data={data} lookups={lookups} />;
  const list = (l: (typeof LISTS)[number]) => (
    <ListField id={fieldId(l.name)} legend={t(l.label)} placeholder={tk(`exercises.placeholders.${l.name}`)} value={data[l.name]} onChange={(v) => set(l.name, v)} addLabel={t(l.add)}
      removeLabel={(n) => t(l.remove, { n })} required={l.req} error={errors[l.name]} itemErrors={itemErrors(errors, l.name)} />
  );
  return (
    <>
      <Section id="basic" icon="edit_note" title={t('exercises.sections.basic')}>
      <TextField id={fieldId('name')} label={t('exercises.fields.name')} placeholder={t('exercises.placeholders.name')} required value={data.name} error={errors.name} maxLength={120}
        onChange={(e) => { set('name', e.target.value); if (slugFollows) set('slug', slugify(e.target.value)); }} />
      <TextField id={fieldId('slug')} label={t('exercises.fields.slug')} placeholder={t('exercises.placeholders.slug')} required help={t('exercises.fields.slug_helper')} value={data.slug} error={errors.slug} maxLength={SLUG_MAX}
        onChange={(e) => { set('slug', e.target.value); onSlugEdited(e.target.value !== ''); }} />
      {/* the server makes the id from the slug at the first save (the create body has no id), so a new exercise shows
          what it will be */}
      <TextField id={fieldId('id')} label={t('exercises.fields.id')} placeholder={t('exercises.placeholders.id')} help={t(exercise ? 'exercises.fields.id_saved_helper' : 'exercises.fields.id_helper')}
        value={exercise?.id ?? slugify(data.slug, '_', ID_MAX)} readOnly />
      <SelectMenuField id={fieldId('category')} label={t('exercises.fields.category')} required options={opts.cat} value={data.category} error={errors.category} onChange={(v) => set('category', v)} />
      <SelectMenuField id={fieldId('difficulty')} label={t('exercises.fields.difficulty')} required options={opts.diff} value={data.difficulty} error={errors.difficulty}
        onChange={(v) => set('difficulty', v as ExerciseInput['difficulty'])} />
      <SelectMenuField id={fieldId('exercise_type')} label={t('exercises.fields.exercise_type')} required options={opts.type} value={data.exercise_type} error={errors.exercise_type}
        onChange={(v) => set('exercise_type', v as ExerciseInput['exercise_type'])} />
      <TextAreaField id={fieldId('description')} label={t('exercises.fields.description')} placeholder={t('exercises.placeholders.description')} required full rows={2} help={t('exercises.fields.description_helper')} value={data.description} error={errors.description}
        onChange={(e) => set('description', e.target.value)} />
      </Section>
      <Section id="equipment" icon="fitness_center" title={t('exercises.sections.equipment')}>
      <CheckboxGroup id={fieldId('equipment_ids')} legend={t('exercises.fields.equipment_ids')} required options={opts.eq} value={data.equipment_ids} error={errors.equipment_ids}
        onChange={(v) => set('equipment_ids', v)} />
      <RadioGroup legend={t('exercises.fields.equipment_match')} value={data.equipment_match} onChange={(v) => set('equipment_match', v === 'any' ? 'any' : 'all')}
        options={[{ value: 'all', label: t('exercises.fields.equipment_match_all') }, { value: 'any', label: t('exercises.fields.equipment_match_any') }]} />
      <TextField id={fieldId('unlisted_equipment')} label={t('exercises.fields.unlisted_equipment')} placeholder={t('exercises.placeholders.unlisted_equipment')} help={t('exercises.fields.unlisted_equipment_helper')} value={data.unlisted_equipment}
        onChange={(e) => set('unlisted_equipment', e.target.value)} />
      </Section>
      <Section id="instructions" icon="view_list" title={t('exercises.sections.instructions')}>
      <TextAreaField id={fieldId('starting_position')} label={t('exercises.fields.starting_position')} placeholder={t('exercises.placeholders.starting_position')} required full={false} rows={2} value={data.starting_position} error={errors.starting_position}
        onChange={(e) => set('starting_position', e.target.value)} />
      <TextAreaField id={fieldId('breathing')} label={t('exercises.fields.breathing')} placeholder={t('exercises.placeholders.breathing')} required full={false} rows={2} value={data.breathing} error={errors.breathing} onChange={(e) => set('breathing', e.target.value)} />
      {list(LISTS[0])}
      <div className="full form-grid ex-pair">
        {list(LISTS[1])}
        {list(LISTS[2])}
      </div>
      </Section>
      <Section id="sets" icon="layers" title={t('exercises.sections.sets')}>
      <div className="full form-grid-3">
        <TextField id={fieldId('recommended_sets')} label={t('exercises.fields.recommended_sets')} placeholder={t('exercises.placeholders.recommended_sets')} required value={data.recommended_sets} error={errors.recommended_sets} onChange={(e) => set('recommended_sets', e.target.value)} />
        <TextField id={fieldId('recommended_reps')} label={t('exercises.fields.recommended_reps')} placeholder={t('exercises.placeholders.recommended_reps')} required value={data.recommended_reps} error={errors.recommended_reps} onChange={(e) => set('recommended_reps', e.target.value)} />
        <TextField id={fieldId('recommended_rest')} label={t('exercises.fields.recommended_rest')} placeholder={t('exercises.placeholders.recommended_rest')} required value={data.recommended_rest} error={errors.recommended_rest} onChange={(e) => set('recommended_rest', e.target.value)} />
      </div>
      </Section>
    </>
  );
}

function ReadOnly({ id, data, lookups }: { id?: string; data: ExerciseInput; lookups: Lookups }) {
  const eq = useMemo(() => new Map(lookups.equipment.map((q) => [q.id, q.display_name])), [lookups.equipment]);
  return (
    <>
      <Section id="basic" icon="edit_note" title={t('exercises.sections.basic')}>
        <ReadOnlyField label={t('exercises.fields.name')}>{data.name}</ReadOnlyField>
        <ReadOnlyField label={t('exercises.fields.slug')}>{data.slug}</ReadOnlyField>
        {id && <ReadOnlyField label={t('exercises.fields.id')}><span className="mono">{id}</span></ReadOnlyField>}
        <ReadOnlyField label={t('exercises.fields.category')}>{human(data.category)}</ReadOnlyField>
        <ReadOnlyField label={t('exercises.fields.difficulty')}>{human(data.difficulty)}</ReadOnlyField>
        <ReadOnlyField label={t('exercises.fields.exercise_type')}>{human(data.exercise_type)}</ReadOnlyField>
        <ReadOnlyField label={t('exercises.fields.description')} full>{data.description}</ReadOnlyField>
      </Section>
      <Section id="equipment" icon="fitness_center" title={t('exercises.sections.equipment')}>
        <ReadOnlyField label={t('exercises.fields.equipment_ids')}>{data.equipment_ids.map((x) => eq.get(x) ?? x).join(', ')}</ReadOnlyField>
        <ReadOnlyField label={t('exercises.fields.equipment_match')}>{t(data.equipment_match === 'any' ? 'exercises.fields.equipment_match_any' : 'exercises.fields.equipment_match_all')}</ReadOnlyField>
        <ReadOnlyField label={t('exercises.fields.unlisted_equipment')}>{data.unlisted_equipment}</ReadOnlyField>
      </Section>
      <Section id="instructions" icon="view_list" title={t('exercises.sections.instructions')}>
        <ReadOnlyField label={t('exercises.fields.starting_position')} full>{data.starting_position}</ReadOnlyField>
        <ReadOnlyList label={t('exercises.fields.movement_steps')} value={data.movement_steps} />
        <ReadOnlyField label={t('exercises.fields.breathing')} full>{data.breathing}</ReadOnlyField>
        <ReadOnlyList label={t('exercises.fields.common_mistakes')} value={data.common_mistakes} />
        <ReadOnlyList label={t('exercises.fields.safety')} value={data.safety} />
      </Section>
      <Section id="sets" icon="layers" title={t('exercises.sections.sets')}>
        <div className="full form-grid-3">
          <ReadOnlyField label={t('exercises.fields.recommended_sets')}>{data.recommended_sets}</ReadOnlyField>
          <ReadOnlyField label={t('exercises.fields.recommended_reps')}>{data.recommended_reps}</ReadOnlyField>
          <ReadOnlyField label={t('exercises.fields.recommended_rest')}>{data.recommended_rest}</ReadOnlyField>
        </div>
      </Section>
    </>
  );
}
