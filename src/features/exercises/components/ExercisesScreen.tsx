'use client';
/* Exercises list (prototype screen 3): search + four filters, the table (name, category, equipment, difficulty,
   type, media, status, and Updated once anything was edited), Add exercise for roles that can create.
   ?muscle=<id> (the exercise count link on Muscles) narrows the list to exercises mapped to that muscle. The param is
   untrusted: a malformed id never reaches the API, an unknown one shows a note and the full list. */
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { t, tn } from '@/shared/copy';
import { useDebounced } from '@/shared/hooks/useDebounced';
import { ApiError, type AdminApi } from '@/shared/lib/api';
import { useQuery } from '@/shared/lib/api/query';
import { isSafeId } from '@/shared/lib/ids';
import { fmtDate, human } from '@/shared/lib/format';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useAnnounce } from '@/shared/store/announce';
import { AppLink, useGuardedNavigate } from '@/shared/store/navGuard';
import type { AdminExercise } from '@/shared/types/admin';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { SelectField } from '@/shared/ui/Field';
import { SearchField } from '@/shared/ui/SearchField';
import { EmptyState, LoadState, NoteBox } from '@/shared/ui/States';
import { StatusTag, Tag } from '@/shared/ui/Tag';
import { NoCreateNote, useCan } from '@/features/auth/components/Can';
import {
  NO_FILTERS, categoryOptions, difficultyOptions, equipmentOptions, filterExercises, hasFilters, mediaSummary, statusOptions, type ExerciseFilters,
} from '../lib/options';

/** The muscle filter: null (none asked), 'unknown' (malformed or no such muscle), or the muscle and its exercises. */
type MuscleFilter = null | 'unknown' | { name: string; ids: Set<string> };
type ListData = Awaited<ReturnType<ReturnType<typeof loader>>>;
const loader = (muscle: string | null) => async (api: AdminApi, signal: AbortSignal) => {
  const byMuscle = async (): Promise<MuscleFilter> => {
    if (muscle == null) return null;
    if (!isSafeId(muscle)) return 'unknown';
    try {
      const r = await api.mapping.exercisesFor(muscle, { signal });
      return { name: r.muscle.display_name, ids: new Set(r.exercise_ids) };
    } catch (e) {
      if (e instanceof ApiError && e.kind === 'not_found') return 'unknown';
      throw e;
    }
  };
  const [rows, lookups, media, muscleFilter] = await Promise.all([api.exercises.list({ signal }), api.lookups({ signal }), api.media.list({ signal }), byMuscle()]);
  return { rows, lookups, media, muscleFilter };
};

export function ExercisesScreen() {
  const muscle = useSearchParams().get('muscle');
  const load = useMemo(() => loader(muscle), [muscle]);
  const q = useQuery(`exercises:list${muscle != null ? `:m=${muscle}` : ''}`, load);
  const go = useGuardedNavigate();
  const canCreate = useCan('exercises', 'create');
  return (
    <div className="screen">
      <PageHeader
        title={t('exercises.title')}
        actions={canCreate && <Button variant="primary" icon="add" onClick={() => go('/exercises/new')}>{t('exercises.add')}</Button>}
      />
      {!canCreate && <NoCreateNote area="exercises" />}
      <LoadState q={q} area="exercises">{(d) => <ExerciseList data={d} />}</LoadState>
    </div>
  );
}

function ExerciseList({ data }: { data: ListData }) {
  const { lookups, media, muscleFilter } = data;
  const router = useRouter();
  const rows = useMemo(() => (muscleFilter && muscleFilter !== 'unknown' ? data.rows.filter((e) => muscleFilter.ids.has(e.id)) : data.rows), [data.rows, muscleFilter]);
  const [f, setF] = useState<ExerciseFilters>(NO_FILTERS);
  const q = useDebounced(f.q);
  const say = useAnnounce();
  const set = (k: keyof ExerciseFilters) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  const eqName = useMemo(() => new Map(lookups.equipment.map((e) => [e.id, e.display_name])), [lookups.equipment]);
  const mediaById = useMemo(() => new Map(media.map((m) => [m.exercise_id, m.media])), [media]);
  const filters = useMemo(() => ({ ...f, q }), [f, q]);
  const list = useMemo(() => filterExercises(rows, filters), [rows, filters]);
  const showUpdated = useMemo(() => rows.some((e) => e.updated), [rows]);
  const opts = useMemo(() => ({ cat: categoryOptions(lookups), eq: equipmentOptions(lookups), diff: difficultyOptions(), st: statusOptions() }), [lookups]);

  const filtered = hasFilters(filters) || (muscleFilter != null && muscleFilter !== 'unknown');
  useEffect(() => { if (filtered) say(tn('common.results_announce', list.length)); }, [list.length, filtered, say]);

  const columns = useMemo<Column<AdminExercise>[]>(() => {
    const cols: Column<AdminExercise>[] = [
      { id: 'name', header: t('exercises.col_name'), rowHeader: true, sortValue: (e) => e.name, cell: (e) => <AppLink className="lnk" href={`/exercises/${e.id}`}>{e.name}</AppLink> },
      { id: 'category', header: t('exercises.col_category'), sortValue: (e) => e.category, cell: (e) => human(e.category) },
      { id: 'equipment', header: t('exercises.col_equipment'), cell: (e) => e.equipment_ids.map((id) => eqName.get(id) ?? id).join(', ') },
      { id: 'difficulty', header: t('exercises.col_difficulty'), sortValue: (e) => e.difficulty, cell: (e) => human(e.difficulty) },
      { id: 'type', header: t('exercises.col_type'), cell: (e) => human(e.exercise_type) },
      { id: 'media', header: t('exercises.col_media'), cell: (e) => mediaSummary(mediaById.get(e.id)) },
      { id: 'status', header: t('exercises.col_status'), sortValue: (e) => e.status, cell: (e) => <StatusTag status={e.status} /> },
    ];
    if (showUpdated) cols.push({ id: 'updated', header: t('exercises.col_updated'), sortValue: (e) => e.updated ?? '', cell: (e) => (e.updated ? fmtDate(e.updated) : t('common.none')) });
    return cols;
  }, [eqName, mediaById, showUpdated]);

  return (
    <>
      {muscleFilter === 'unknown' && <div className="ana-gap"><NoteBox icon="info">{t('exercises.filter_muscle_unknown')}</NoteBox></div>}
      {muscleFilter && muscleFilter !== 'unknown' && (
        <div className="row-x ana-gap">
          <Tag icon="accessibility_new" tone="strong">{t('exercises.filter_muscle', { name: muscleFilter.name })}</Tag>
          <Button size="sm" variant="ghost" icon="close" onClick={() => router.replace('/exercises')}>{t('exercises.filter_muscle_clear')}</Button>
        </div>
      )}
      <div className="toolbar">
        <SearchField id="e-q" label={t('exercises.search_label')} placeholder={t('exercises.search_placeholder')} value={f.q} onChange={set('q')} />
        <SelectField id="e-cat" label={t('exercises.filter_category')} placeholder={t('common.all')} options={opts.cat} value={f.category} onChange={(e) => set('category')(e.target.value)} />
        <SelectField id="e-eq" label={t('exercises.filter_equipment')} placeholder={t('common.all')} options={opts.eq} value={f.equipment} onChange={(e) => set('equipment')(e.target.value)} />
        <SelectField id="e-diff" label={t('exercises.filter_difficulty')} placeholder={t('common.all')} options={opts.diff} value={f.difficulty} onChange={(e) => set('difficulty')(e.target.value)} />
        <SelectField id="e-st" label={t('exercises.filter_status')} placeholder={t('common.all')} options={opts.st} value={f.status} onChange={(e) => set('status')(e.target.value)} />
        {hasFilters(f) && <Button variant="ghost" onClick={() => setF(NO_FILTERS)}>{t('common.clear_filters')}</Button>}
      </div>
      <DataTable
        rows={list}
        total={data.rows.length}
        columns={columns}
        rowKey={(e) => e.id}
        label={t('exercises.title')}
        empty={<EmptyState icon="search" text={t('exercises.empty_title')} action={<Button onClick={() => setF(NO_FILTERS)}>{t('exercises.empty_action')}</Button>} />}
      />
    </>
  );
}
