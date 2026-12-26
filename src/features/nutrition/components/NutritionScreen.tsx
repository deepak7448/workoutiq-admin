'use client';
/* /nutrition (user mockup 2026-12-26): Indian foods with per-100 g values (estimates, tagged). Five tiles with the
   server's counts (total and per diet tag), search over the name (debounced), Category and Diet tag filters, then the
   table (or the same page as cards, remembered per browser) that the server searches, filters, sorts and pages
   (usePages + Pager). Each row has the category chip, the diet chips and a ⋮ menu (Edit, Delete) for roles that may.
   No row checkboxes: foods have no bulk action. */
import { useMemo, useState } from 'react';
import { Can, NoCreateNote } from '@/features/auth/components/Can';
import { t } from '@/shared/copy';
import { usePages } from '@/shared/hooks/usePages';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useQuery } from '@/shared/lib/api/query';
import type { FoodsSummary } from '@/shared/lib/api/types';
import { human } from '@/shared/lib/format';
import { readJson, STORAGE_KEYS, writeJson } from '@/shared/storage';
import { AppLink, useGuardedNavigate } from '@/shared/store/navGuard';
import type { Food } from '@/shared/types/data';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { Pager } from '@/shared/ui/Pager';
import { SearchField } from '@/shared/ui/SearchField';
import { SelectMenuField } from '@/shared/ui/SelectMenu';
import { EmptyState, LoadState, NoMatchState } from '@/shared/ui/States';
import { SummaryTiles, type TileDef } from '@/shared/ui/SummaryTiles';
import { TablePanel } from '@/shared/ui/TablePanel';
import { Tag } from '@/shared/ui/Tag';
import { ViewToggle, type ViewOption } from '@/shared/ui/ViewToggle';
import { DIET_LOOK, DIET_TAGS, dietLabel } from '../lib/foodLook';
import { FoodGrid } from './FoodGrid';
import { useFoodRowActions } from './FoodRowActions';
import { CategoryTag, DietTags } from './FoodTags';

const DIET_OPTIONS = DIET_TAGS.map((v) => ({ value: v, label: dietLabel(v) }));

const BASE_COLUMNS: Column<Food>[] = [
  { id: 'name', header: t('nutrition.col_name'), rowHeader: true, sortable: true, cell: (f) => <AppLink className="lnk" href={`/nutrition/${encodeURIComponent(f.id)}`}>{f.display_name}</AppLink> },
  { id: 'category', header: t('nutrition.col_category'), sortable: true, cell: (f) => <CategoryTag category={f.category} /> },
  { id: 'kcal', header: t('nutrition.col_kcal'), num: true, sortable: true, cell: (f) => f.per_100g.kcal },
  { id: 'protein', header: t('nutrition.col_protein'), num: true, sortable: true, cell: (f) => f.per_100g.protein_g },
  { id: 'carbs', header: t('nutrition.col_carbs'), num: true, sortable: true, cell: (f) => f.per_100g.carbs_g },
  { id: 'fat', header: t('nutrition.col_fat'), num: true, sortable: true, cell: (f) => f.per_100g.fat_g },
  { id: 'diet', header: t('nutrition.col_diet'), cell: (f) => <DietTags tags={f.diet_tags} /> },
];

const NO_FILTERS = { category: '', diet: '' };

const TILES: TileDef<FoodsSummary>[] = [
  { label: t('nutrition.tile_total'), icon: 'restaurant', tone: 'accent', value: (s) => s.total },
  ...DIET_TAGS.map((tag): TileDef<FoodsSummary> => ({ label: t(`nutrition.tile_${tag}`), icon: DIET_LOOK[tag].icon, tone: DIET_LOOK[tag].tone, value: (s) => s[tag] })),
];

type View = 'list' | 'grid';
const VIEWS: ViewOption<View>[] = [
  { value: 'list', label: t('nutrition.view_list'), icon: 'view_list' },
  { value: 'grid', label: t('nutrition.view_grid'), icon: 'grid_view' },
];
/** The saved view is untrusted (browser storage): anything but 'grid' is the table. */
const savedView = (): View => (readJson<unknown>(STORAGE_KEYS.nutritionView) === 'grid' ? 'grid' : 'list');

export function NutritionScreen() {
  const [query, setQuery] = useState('');
  const [f, setF] = useState(NO_FILTERS);
  const [view, setView] = useState<View>(savedView);
  const list = usePages('foods', (api, o) => api.foods.list(o), f, { search: query, initialSort: { sort: 'name', order: 'asc' }, numbered: true });
  const lookups = useQuery('lookups', (api, signal) => api.lookups({ signal }));
  const categories = useMemo(() => (lookups.data?.foodCategories ?? []).map((c) => ({ value: c, label: human(c) })), [lookups.data]);
  const rowActions = useFoodRowActions();
  const columns = rowActions.cell ? [...BASE_COLUMNS, { id: 'actions', header: t('common.col_actions'), cell: rowActions.cell }] : BASE_COLUMNS;
  const go = useGuardedNavigate();
  const active = Boolean(query.trim() || f.category || f.diet);
  const clear = () => { setQuery(''); setF(NO_FILTERS); };
  const chooseView = (v: View) => { setView(v); writeJson(STORAGE_KEYS.nutritionView, v); };
  return (
    <div className="screen">
      <PageHeader title={t('nutrition.title')} lead={t('nutrition.lead')} tags={<Tag>{t('nutrition.estimate_tag')}</Tag>} actions={
        <Can area="nutrition" action="create" otherwise={<NoCreateNote area="nutrition" />}>
          <Button variant="primary" icon="add" onClick={() => go('/nutrition/new')}>{t('nutrition.add')}</Button>
        </Can>
      } />
      <SummaryTiles name="foods" load={(api, signal) => api.foods.summary({ signal })} tiles={TILES} />
      <TablePanel toolbar={<>
        <SearchField label={t('nutrition.search_label')} placeholder={t('nutrition.search_placeholder')} value={query} onChange={setQuery} id="f-q" />
        <SelectMenuField filter label={t('nutrition.filter_category')} placeholder={t('common.all')} options={categories} value={f.category} onChange={(v) => setF((c) => ({ ...c, category: v }))} />
        <SelectMenuField filter label={t('nutrition.filter_diet')} placeholder={t('common.all')} options={DIET_OPTIONS} value={f.diet} onChange={(v) => setF((c) => ({ ...c, diet: v }))} />
        {active && <Button variant="ghost" onClick={clear}>{t('common.clear_filters')}</Button>}
        <span className="sp" />
        <ViewToggle label={t('nutrition.view_label')} options={VIEWS} value={view} onChange={chooseView} />
      </>}>
        <LoadState q={list.query} area="nutrition">{(page) => (
          <>
            {view === 'list' || !page.items.length
              ? <DataTable rows={page.items} columns={columns} rowKey={(x) => x.id} label={t('nutrition.title')}
                server={{ sort: list.sort, onSort: list.sortBy, busy: list.busy }}
                empty={active ? <NoMatchState text={t('nutrition.empty_title')} clearLabel={t('nutrition.empty_action')} onClear={clear} /> : <EmptyState text={t('nutrition.empty_title')} />} />
              : <FoodGrid rows={page.items} busy={list.busy} />}
            <Pager pager={list.pager} />
          </>
        )}</LoadState>
      </TablePanel>
      {rowActions.dialog}
    </div>
  );
}
