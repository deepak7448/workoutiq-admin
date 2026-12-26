/* The food editor's right rail (user mockup 2026-12-26), live from the form. No picture (user rule: foods have no
   photo and we don't invent one): the preview is the category's icon tile, the name, the state and the chips the list
   shows. Then the per-100 g values, "—" while a field is empty; the page header's Estimate tag covers them. */
import { t, tk } from '@/shared/copy';
import { Card } from '@/shared/ui/Card';
import { Icon, IconTile, type IconName } from '@/shared/ui/Icon';
import { NoValue } from '@/shared/ui/NoValue';
import { MACRO_FIELDS, type FoodDraft } from '../lib/foodDraft';
import { categoryLook } from '../lib/foodLook';
import { CategoryTag, DietTags } from './FoodTags';

const MACRO_ICON: Record<(typeof MACRO_FIELDS)[number], IconName> = { kcal: 'flame', protein_g: 'fitness_center', carbs_g: 'wheat', fat_g: 'droplet' };

function macroValue(field: (typeof MACRO_FIELDS)[number], raw: string) {
  const n = raw.trim();
  if (n === '') return <NoValue />;
  return field === 'kcal' ? t('nutrition.summary.kcal_value', { n }) : t('nutrition.summary.g_value', { n });
}

export function FoodPreview({ draft: d }: { draft: FoodDraft }) {
  const look = categoryLook(d.category);
  return (
    <aside className="food-rail" aria-label={t('nutrition.sections.preview')}>
      <Card className="food-card" icon="preview" title={t('nutrition.sections.preview')} titleId="food-preview-t" lead={t('nutrition.preview_note')}>
        <div className="food-preview">
          <span className="food-preview-ico"><IconTile name={look.icon} tone={look.tone} /></span>
          <div className="food-preview-text">
            <p className="food-preview-name">{d.display_name.trim() || t('nutrition.preview_name_empty')}</p>
            {d.state.trim() && <p className="muted">{d.state}</p>}
            <div className="row-x">
              {d.category && <CategoryTag category={d.category} />}
              <DietTags tags={d.diet_tags} />
            </div>
          </div>
        </div>
      </Card>
      <Card className="food-card" icon="bar_chart" title={t('nutrition.sections.summary')} titleId="food-summary-t">
        <dl className="food-summary">
          {MACRO_FIELDS.map((k) => (
            <div key={k}>
              <dt><Icon name={MACRO_ICON[k]} size="sm" />{tk(`nutrition.summary.${k}`)}</dt>
              <dd>{macroValue(k, d[k])}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </aside>
  );
}
