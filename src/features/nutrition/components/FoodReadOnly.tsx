'use client';
/* A food for a role without nutrition.edit: values as text, servings as a list. Values are estimates (tagged). */
import { t } from '@/shared/copy';
import { human } from '@/shared/lib/format';
import { ReadOnlyField } from '@/shared/ui/Field';
import { NoteBox } from '@/shared/ui/States';
import type { Food } from '@/shared/types/data';

export function FoodReadOnly({ food: f }: { food: Food }) {
  return (
    <>
      <NoteBox icon="visibility">{t('common.read_only_note')}</NoteBox>
      <div className="form-grid sec-sm">
        <ReadOnlyField label={t('nutrition.fields.display_name')}>{f.display_name}</ReadOnlyField>
        <ReadOnlyField label={t('nutrition.fields.hindi_name')}>{f.hindi_name}</ReadOnlyField>
        <ReadOnlyField label={t('nutrition.fields.category')}>{human(f.category)}</ReadOnlyField>
        <ReadOnlyField label={t('nutrition.fields.state')}>{f.state}</ReadOnlyField>
        <div className="full form-grid-4">
          <ReadOnlyField label={t('nutrition.fields.kcal')}>{String(f.per_100g.kcal)}</ReadOnlyField>
          <ReadOnlyField label={t('nutrition.fields.protein_g')}>{String(f.per_100g.protein_g)}</ReadOnlyField>
          <ReadOnlyField label={t('nutrition.fields.carbs_g')}>{String(f.per_100g.carbs_g)}</ReadOnlyField>
          <ReadOnlyField label={t('nutrition.fields.fat_g')}>{String(f.per_100g.fat_g)}</ReadOnlyField>
        </div>
        <ReadOnlyField label={t('nutrition.fields.portions')} full>
          <ul className="ro-list">
            {f.portions.map((p) => <li key={p.id}>{t('nutrition.fields.portion_value', { label: p.label, grams: p.grams })}</li>)}
          </ul>
        </ReadOnlyField>
        <ReadOnlyField label={t('nutrition.fields.diet_tags')}>{f.diet_tags.map(human).join(', ')}</ReadOnlyField>
        <ReadOnlyField label={t('nutrition.fields.source')} full>{f.source}</ReadOnlyField>
      </div>
    </>
  );
}
