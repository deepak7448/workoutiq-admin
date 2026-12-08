'use client';
/* /nutrition (prototype 9): Indian foods with per-100 g values (estimates, tagged), search over the name and the
   Hindi name (debounced), Category and Diet tag filters, a sortable paginated table, the result count announced. */
import { useEffect, useMemo, useState } from 'react';
import { Can, NoCreateNote } from '@/features/auth/components/Can';
import { t, tn } from '@/shared/copy';
import { useDebounced } from '@/shared/hooks/useDebounced';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useQuery } from '@/shared/lib/api/query';
import { human } from '@/shared/lib/format';
import { useAnnounce } from '@/shared/store/announce';
import { AppLink, useGuardedNavigate } from '@/shared/store/navGuard';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { SelectField } from '@/shared/ui/Field';
import { SearchField } from '@/shared/ui/SearchField';
import { EmptyState, LoadState } from '@/shared/ui/States';
import { Tag } from '@/shared/ui/Tag';
import type { Food } from '@/shared/types/data';

const DIET = ['veg', 'vegan', 'egg', 'non_veg'].map((v) => ({ value: v, label: human(v) }));

const COLUMNS: Column<Food>[] = [
  { id: 'name', header: t('nutrition.col_name'), rowHeader: true, sortValue: (f) => f.display_name, cell: (f) => <AppLink className="lnk" href={`/nutrition/${encodeURIComponent(f.id)}`}>{f.display_name}</AppLink> },
  { id: 'category', header: t('nutrition.col_category'), sortValue: (f) => f.category, cell: (f) => human(f.category) },
  { id: 'kcal', header: t('nutrition.col_kcal'), num: true, sortValue: (f) => f.per_100g.kcal, cell: (f) => f.per_100g.kcal },
  { id: 'protein', header: t('nutrition.col_protein'), num: true, sortValue: (f) => f.per_100g.protein_g, cell: (f) => f.per_100g.protein_g },
  { id: 'carbs', header: t('nutrition.col_carbs'), num: true, sortValue: (f) => f.per_100g.carbs_g, cell: (f) => f.per_100g.carbs_g },
  { id: 'fat', header: t('nutrition.col_fat'), num: true, sortValue: (f) => f.per_100g.fat_g, cell: (f) => f.per_100g.fat_g },
  { id: 'diet', header: t('nutrition.col_diet'), cell: (f) => f.diet_tags.map(human).join(', ') },
];

export function NutritionScreen() {
  const q = useQuery('nutrition:list', (api, signal) => api.foods.list({ signal }));
  const go = useGuardedNavigate();
  return (
    <div className="screen">
      <PageHeader title={t('nutrition.title')} tags={<Tag>{t('nutrition.estimate_tag')}</Tag>} actions={
        <Can area="nutrition" action="create" otherwise={<NoCreateNote area="nutrition" />}>
          <Button variant="primary" icon="add" onClick={() => go('/nutrition/new')}>{t('nutrition.add')}</Button>
        </Can>
      } />
      <LoadState q={q} area="nutrition">{(rows) => <FoodList rows={rows} />}</LoadState>
    </div>
  );
}

function FoodList({ rows }: { rows: Food[] }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [diet, setDiet] = useState('');
  const dq = useDebounced(query.trim().toLowerCase(), 200);
  const say = useAnnounce();
  // the search text of each food, built once per data load (not per keystroke)
  const haystack = useMemo(() => new Map(rows.map((f) => [f.id, `${f.display_name} ${f.hindi_name ?? ''}`.toLowerCase()])), [rows]);
  const categories = useMemo(() => [...new Set(rows.map((f) => f.category))].map((c) => ({ value: c, label: human(c) })), [rows]);
  const filtered = useMemo(() => rows.filter((f) =>
    (!dq || (haystack.get(f.id) ?? '').includes(dq)) && (!category || f.category === category) && (!diet || f.diet_tags.includes(diet as Food['diet_tags'][number]))), [rows, haystack, dq, category, diet]);
  const active = Boolean(dq || category || diet);
  useEffect(() => { if (active) say(tn('common.results_announce', filtered.length)); }, [active, filtered.length, say]);
  const clear = () => { setQuery(''); setCategory(''); setDiet(''); };

  return (
    <>
      <div className="toolbar">
        <SearchField label={t('nutrition.search_label')} placeholder={t('nutrition.search_placeholder')} value={query} onChange={setQuery} id="f-q" />
        <SelectField label={t('nutrition.filter_category')} placeholder={t('common.all')} options={categories} value={category} onChange={(e) => setCategory(e.target.value)} />
        <SelectField label={t('nutrition.filter_diet')} placeholder={t('common.all')} options={DIET} value={diet} onChange={(e) => setDiet(e.target.value)} />
        {(query || category || diet) && <Button variant="ghost" onClick={clear}>{t('common.clear_filters')}</Button>}
      </div>
      <DataTable rows={filtered} total={rows.length} columns={COLUMNS} rowKey={(f) => f.id} label={t('nutrition.title')}
        empty={<EmptyState text={t('nutrition.empty_title')} action={active ? <Button onClick={clear}>{t('nutrition.empty_action')}</Button> : undefined} />} />
    </>
  );
}
