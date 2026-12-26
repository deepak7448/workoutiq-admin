'use client';
/* Exercises list (prototype 3, user mockup 2026-12-25): stat tiles from the server, search + five filters, the table
   (or the same page as cards, remembered per browser), row actions (pencil + ⋯), selection with bulk actions, numbered
   pages with rows per page, Import / Export and Add exercise for roles that may. The server searches, filters, sorts
   and pages (usePages numbered + Pager).
   ?muscle=<id> (the exercise count link on Muscles) narrows the list to exercises mapped to that muscle (the
   server's `muscle` filter). The param is untrusted: a malformed id never reaches the API, an unknown one shows a
   note and the full list.
   ?status=draft|published (the dashboard's Needs attention) starts the list with that Status filter; any other value
   is ignored. */
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '@/shared/copy';
import { usePages } from '@/shared/hooks/usePages';
import { ApiError, type AdminApi } from '@/shared/lib/api';
import { useQuery } from '@/shared/lib/api/query';
import type { ExerciseFilters as ServerFilters, ExerciseSort, ExercisesSummary, ListQuery, Lookups } from '@/shared/lib/api/types';
import { isSafeId } from '@/shared/lib/ids';
import { fmtDate, human } from '@/shared/lib/format';
import { PageHeader } from '@/shared/layout/PageHeader';
import { readJson, STORAGE_KEYS, writeJson } from '@/shared/storage';
import { AppLink, useGuardedNavigate } from '@/shared/store/navGuard';
import type { AdminExercise } from '@/shared/types/admin';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column, type Selection } from '@/shared/ui/DataTable';
import { NoValue } from '@/shared/ui/NoValue';
import { Pager } from '@/shared/ui/Pager';
import { SearchField } from '@/shared/ui/SearchField';
import { SelectMenuField } from '@/shared/ui/SelectMenu';
import { SummaryTiles, type TileDef } from '@/shared/ui/SummaryTiles';
import { TablePanel } from '@/shared/ui/TablePanel';
import { LoadState, NoMatchState, NoteBox } from '@/shared/ui/States';
import { StatusTag, Tag } from '@/shared/ui/Tag';
import { ViewToggle, type ViewOption } from '@/shared/ui/ViewToggle';
import { NoCreateNote, useCan } from '@/features/auth/components/Can';
import {
  NO_FILTERS, categoryOptions, difficultyOptions, equipmentOptions, hasFilters, statusOptions, typeOptions, type ExerciseFilters,
} from '../lib/options';
import { ExerciseBulkActions } from './ExerciseBulkActions';
import { ExerciseGrid } from './ExerciseGrid';
import { ImportExportMenu } from './ImportExport';
import { MediaIcons } from './MediaIcons';
import { useRowActions } from './RowActions';

/** The muscle filter: null (none asked), 'unknown' (malformed or no such muscle), or the muscle. */
type MuscleFilter = null | 'unknown' | { id: string; name: string };
const loader = (muscle: string | null) => async (api: AdminApi, signal: AbortSignal) => {
  const byMuscle = async (): Promise<MuscleFilter> => {
    if (muscle == null) return null;
    if (!isSafeId(muscle)) return 'unknown';
    try {
      const m = await api.muscles.get(muscle, { signal });
      return { id: m.id, name: m.display_name };
    } catch (e) {
      if (e instanceof ApiError && e.kind === 'not_found') return 'unknown';
      throw e;
    }
  };
  const [lookups, muscleFilter] = await Promise.all([api.lookups({ signal }), byMuscle()]);
  return { lookups, muscleFilter };
};

type View = 'list' | 'grid';
type ExportQuery = ListQuery<ServerFilters, ExerciseSort>;

const TILES: TileDef<ExercisesSummary>[] = [
  { label: t('exercises.tile_total'), icon: 'fitness_center', tone: 'accent', value: (s) => s.total },
  { label: t('exercises.tile_published'), icon: 'check_circle', tone: 'accent', value: (s) => s.published },
  { label: t('exercises.tile_draft'), icon: 'edit_note', tone: 'gold', value: (s) => s.draft },
  { label: t('exercises.tile_media_pending'), icon: 'perm_media', tone: 'violet', value: (s) => s.media_pending },
];
const VIEWS: ViewOption<View>[] = [
  { value: 'grid', label: t('exercises.view_grid'), icon: 'grid_view' },
  { value: 'list', label: t('exercises.view_list'), icon: 'view_list' },
];
/** The saved view is untrusted (browser storage): anything but 'grid' is the table. */
const savedView = (): View => (readJson<unknown>(STORAGE_KEYS.exercisesView) === 'grid' ? 'grid' : 'list');

export function ExercisesScreen() {
  const params = useSearchParams();
  const muscle = params.get('muscle');
  const status = params.get('status');
  const load = useMemo(() => loader(muscle), [muscle]);
  const q = useQuery(`exercises:meta${muscle != null ? `:m=${muscle}` : ''}`, load);
  const go = useGuardedNavigate();
  const canCreate = useCan('exercises', 'create');
  // what the list shows now, for Export (the list keeps it up to date)
  const shown = useRef<ExportQuery>({});
  return (
    <div className="screen">
      <PageHeader
        title={t('exercises.title')}
        lead={t('exercises.lead')}
        actions={<>
          <ImportExportMenu exportQuery={() => shown.current} />
          {canCreate ? <Button variant="primary" icon="add" onClick={() => go('/exercises/new')}>{t('exercises.add')}</Button> : <NoCreateNote area="exercises" />}
        </>}
      />
      <SummaryTiles name="exercises" load={(api, signal) => api.exercises.summary({ signal })} tiles={TILES} />
      <LoadState q={q} area="exercises">{(d) => <ExerciseList lookups={d.lookups} muscleFilter={d.muscleFilter} shownRef={shown} initialStatus={status} />}</LoadState>
    </div>
  );
}

function ExerciseList({ lookups, muscleFilter, shownRef, initialStatus }: { lookups: Lookups; muscleFilter: MuscleFilter; shownRef: { current: ExportQuery }; initialStatus: string | null }) {
  const router = useRouter();
  const [f, setF] = useState<ExerciseFilters>(() => ({ ...NO_FILTERS, status: statusOptions().some((o) => o.value === initialStatus) ? initialStatus ?? '' : '' }));
  const [view, setView] = useState<View>(savedView);
  const set = (k: keyof ExerciseFilters) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const { q, ...rest } = f;
  const muscle = muscleFilter && muscleFilter !== 'unknown' ? muscleFilter.id : '';
  const list = usePages('exercises', (api, o) => api.exercises.list(o), { ...rest, muscle }, { search: q, initialSort: { sort: 'name', order: 'asc' }, numbered: true });
  const { filters, q: search, sort, order } = list.params;
  useEffect(() => { shownRef.current = { filters, q: search, sort, order }; });

  const rowActions = useRowActions();
  const canBulk = useCan('exercises', 'publish');
  // the selection belongs to the page on screen: another page, filter, sort or page size starts it empty
  const pageKey = `${JSON.stringify(list.params)}:${list.pager.page}`;
  const [picked, setPicked] = useState({ key: pageKey, ids: new Set<string>() });
  const selectedIds = picked.key === pageKey ? picked.ids : new Set<string>();
  const pick = (ids: Iterable<string>) => setPicked({ key: pageKey, ids: new Set(ids) });

  const eqName = useMemo(() => new Map(lookups.equipment.map((e) => [e.id, e.display_name])), [lookups.equipment]);
  const opts = useMemo(() => ({ cat: categoryOptions(lookups), eq: equipmentOptions(lookups), diff: difficultyOptions(), type: typeOptions(), st: statusOptions() }), [lookups]);
  const chooseView = (v: View) => { setView(v); writeJson(STORAGE_KEYS.exercisesView, v); };

  const columns: Column<AdminExercise>[] = [
    { id: 'name', header: t('exercises.col_name'), rowHeader: true, sortable: true, cell: (e) => <AppLink className="lnk" href={`/exercises/${e.id}`}>{e.name}</AppLink> },
    { id: 'category', header: t('exercises.col_category'), sortable: true, cell: (e) => human(e.category) },
    { id: 'equipment', header: t('exercises.col_equipment'), cell: (e) => e.equipment_ids.map((id) => eqName.get(id) ?? id).join(', ') },
    { id: 'difficulty', header: t('exercises.col_difficulty'), sortable: true, cell: (e) => <Tag>{human(e.difficulty)}</Tag> },
    { id: 'type', header: t('exercises.col_type'), cell: (e) => human(e.exercise_type) },
    { id: 'media', header: t('exercises.col_media'), cell: (e) => <MediaIcons media={e.media} /> },
    { id: 'status', header: t('exercises.col_status'), sortable: true, cell: (e) => <StatusTag status={e.status} /> },
    { id: 'updated', header: t('exercises.col_updated'), sortable: true, nowrap: true, cell: (e) => (e.updated ? fmtDate(e.updated) : <NoValue />) },
    { id: 'actions', header: t('common.col_actions'), cell: rowActions.cell },
  ];

  return (
    <>
      {muscleFilter === 'unknown' && <div className="ana-gap"><NoteBox icon="info">{t('exercises.filter_muscle_unknown')}</NoteBox></div>}
      {muscleFilter && muscleFilter !== 'unknown' && (
        <div className="row-x ana-gap">
          <Tag icon="accessibility_new" tone="strong">{t('exercises.filter_muscle', { name: muscleFilter.name })}</Tag>
          <Button size="sm" variant="ghost" icon="close" onClick={() => router.replace('/exercises')}>{t('exercises.filter_muscle_clear')}</Button>
        </div>
      )}
      <TablePanel toolbar={<>
        <SearchField id="e-q" label={t('exercises.search_label')} placeholder={t('exercises.search_placeholder')} value={f.q} onChange={set('q')} />
        <SelectMenuField filter id="e-cat" label={t('exercises.filter_category')} placeholder={t('common.all')} options={opts.cat} value={f.category} onChange={set('category')} />
        <SelectMenuField filter id="e-eq" label={t('exercises.filter_equipment')} placeholder={t('common.all')} options={opts.eq} value={f.equipment} onChange={set('equipment')} />
        <SelectMenuField filter id="e-diff" label={t('exercises.filter_difficulty')} placeholder={t('common.all')} options={opts.diff} value={f.difficulty} onChange={set('difficulty')} />
        <SelectMenuField filter id="e-type" label={t('exercises.filter_type')} placeholder={t('common.all')} options={opts.type} value={f.type} onChange={set('type')} />
        <SelectMenuField filter id="e-st" label={t('exercises.filter_status')} placeholder={t('common.all')} options={opts.st} value={f.status} onChange={set('status')} />
        {hasFilters(f) && <Button variant="ghost" onClick={() => setF(NO_FILTERS)}>{t('common.clear_filters')}</Button>}
        <span className="sp" />
        <ViewToggle label={t('exercises.view_label')} options={VIEWS} value={view} onChange={chooseView} />
      </>}>
        <LoadState q={list.query} area="exercises">{(page) => {
          const selected = page.items.filter((e) => selectedIds.has(e.id));
          const selection: Selection<AdminExercise> | undefined = canBulk ? {
            selected: new Set(selected.map((e) => e.id)),
            onChange: pick,
            rowLabel: (e) => t('exercises.select_row', { name: e.name }),
            allLabel: t('exercises.select_page'),
          } : undefined;
          const empty = <NoMatchState text={t('exercises.empty_title')} clearLabel={t('exercises.empty_action')} onClear={() => setF(NO_FILTERS)} />;
          return (
            <>
              {canBulk && <ExerciseBulkActions selected={selected} onSelect={pick} />}
              {view === 'list' || !page.items.length
                ? <DataTable rows={page.items} columns={columns} rowKey={(e) => e.id} label={t('exercises.title')} selection={selection}
                  server={{ sort: list.sort, onSort: list.sortBy, busy: list.busy }} empty={empty} />
                : <ExerciseGrid rows={page.items} selection={selection} busy={list.busy} />}
              {page.items.length > 0 && (
                <Pager pager={list.pager} />
              )}
            </>
          );
        }}</LoadState>
      </TablePanel>
      {rowActions.dialog}
      {rowActions.statusSlot}
    </>
  );
}
