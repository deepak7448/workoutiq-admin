'use client';
/* /nutrition (prototype 9): Indian foods with per-100 g values (estimates, tagged), search over the name (debounced), Category and Diet tag filters, a table the server searches, filters, sorts and pages
   (25 rows, usePages + Pager). */
import { useMemo, useState } from 'react';
import { Can, NoCreateNote } from '@/features/auth/components/Can';
import { t } from '@/shared/copy';
import { usePages } from '@/shared/hooks/usePages';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useQuery } from '@/shared/lib/api/query';
import { human } from '@/shared/lib/format';
import { AppLink, useGuardedNavigate } from '@/shared/store/navGuard';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { SelectField } from '@/shared/ui/Field';
import { Pager } from '@/shared/ui/Pager';
import { SearchField } from '@/shared/ui/SearchField';
import { TablePanel } from '@/shared/ui/TablePanel';
import { EmptyState, LoadState, NoMatchState } from '@/shared/ui/States';
import { Tag } from '@/shared/ui/Tag';
import type { Food } from '@/shared/types/data';

const DIET = ['veg', 'vegan', 'egg', 'non_veg'].map((v) => ({ value: v, label: human(v) }));

const COLUMNS: Column<Food>[] = [
  { id: 'name', header: t('nutrition.col_name'), rowHeader: true, sortable: true, cell: (f) => <AppLink className="lnk" href={`/nutrition/${encodeURIComponent(f.id)}`}>{f.display_name}</AppLink> },
  { id: 'category', header: t('nutrition.col_category'), sortable: true, cell: (f) => human(f.category) },
  { id: 'kcal', header: t('nutrition.col_kcal'), num: true, sortable: true, cell: (f) => f.per_100g.kcal },
  { id: 'protein', header: t('nutrition.col_protein'), num: true, sortable: true, cell: (f) => f.per_100g.protein_g },
  { id: 'carbs', header: t('nutrition.col_carbs'), num: true, sortable: true, cell: (f) => f.per_100g.carbs_g },
  { id: 'fat', header: t('nutrition.col_fat'), num: true, sortable: true, cell: (f) => f.per_100g.fat_g },
  { id: 'diet', header: t('nutrition.col_diet'), cell: (f) => f.diet_tags.map(human).join(', ') },
];

const NO_FILTERS = { category: '', diet: '' };

export function NutritionScreen() {
  const [query, setQuery] = useState('');
  const [f, setF] = useState(NO_FILTERS);
  const list = usePages('foods', (api, o) => api.foods.list(o), f, { search: query, initialSort: { sort: 'name', order: 'asc' } });
  const lookups = useQuery('lookups', (api, signal) => api.lookups({ signal }));
  const categories = useMemo(() => (lookups.data?.foodCategories ?? []).map((c) => ({ value: c, label: human(c) })), [lookups.data]);
  const go = useGuardedNavigate();
  const active = Boolean(query.trim() || f.category || f.diet);
  const clear = () => { setQuery(''); setF(NO_FILTERS); };
  return (
    <div className="screen">
      <PageHeader title={t('nutrition.title')} tags={<Tag>{t('nutrition.estimate_tag')}</Tag>} actions={
        <Can area="nutrition" action="create" otherwise={<NoCreateNote area="nutrition" />}>
          <Button variant="primary" icon="add" onClick={() => go('/nutrition/new')}>{t('nutrition.add')}</Button>
        </Can>
      } />
      <TablePanel toolbar={<>
        <SearchField label={t('nutrition.search_label')} placeholder={t('nutrition.search_placeholder')} value={query} onChange={setQuery} id="f-q" />
        <SelectField label={t('nutrition.filter_category')} placeholder={t('common.all')} options={categories} value={f.category} onChange={(e) => setF((c) => ({ ...c, category: e.target.value }))} />
        <SelectField label={t('nutrition.filter_diet')} placeholder={t('common.all')} options={DIET} value={f.diet} onChange={(e) => setF((c) => ({ ...c, diet: e.target.value }))} />
        {active && <Button variant="ghost" onClick={clear}>{t('common.clear_filters')}</Button>}
      </>}>
        <LoadState q={list.query} area="nutrition">{(page) => (
          <>
            <DataTable rows={page.items} columns={COLUMNS} rowKey={(x) => x.id} label={t('nutrition.title')}
              server={{ sort: list.sort, onSort: list.sortBy, busy: list.busy }}
              empty={active ? <NoMatchState text={t('nutrition.empty_title')} clearLabel={t('nutrition.empty_action')} onClear={clear} /> : <EmptyState text={t('nutrition.empty_title')} />} />
            <Pager pager={list.pager} />
          </>
        )}</LoadState>
      </TablePanel>
    </div>
  );
}
