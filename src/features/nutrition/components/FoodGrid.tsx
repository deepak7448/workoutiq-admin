/* The Nutrition list as cards (the grid view): the same page of rows as the table, each with its name (the link),
   category, the per-100 g values and the diet tags. */
import { t } from '@/shared/copy';
import { AppLink } from '@/shared/store/navGuard';
import type { Food } from '@/shared/types/data';
import { CategoryTag, DietTags } from './FoodTags';

export function FoodGrid({ rows, busy }: { rows: Food[]; busy?: boolean }) {
  return (
    <ul className="item-grid" aria-label={t('nutrition.title')} aria-busy={busy || undefined}>
      {rows.map((f) => (
        <li key={f.id} className="item-card">
          <div className="item-card-head">
            <AppLink className="lnk" href={`/nutrition/${encodeURIComponent(f.id)}`}>{f.display_name}</AppLink>
            <CategoryTag category={f.category} />
          </div>
          <p className="muted">{t('nutrition.card_per_100g', { kcal: f.per_100g.kcal, protein: f.per_100g.protein_g, carbs: f.per_100g.carbs_g, fat: f.per_100g.fat_g })}</p>
          <DietTags tags={f.diet_tags} />
        </li>
      ))}
    </ul>
  );
}
