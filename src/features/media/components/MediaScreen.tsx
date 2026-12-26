'use client';
/* Exercise media list (prototype 7, user mockup 2026-12-26): every exercise with its image and video slot status, the
   two as one Media status, and a ⋯ menu that opens the exercise's media (and its exercise or mapping, for roles that
   may view them). The server searches, filters, sorts and sends 25 rows a page (usePages + Pager); No row selection: media has no bulk action. */
import { useCallback, useMemo, useState } from 'react';
import { t } from '@/shared/copy';
import { usePages } from '@/shared/hooks/usePages';
import type { MediaRow } from '@/shared/lib/api/types';
import { PageHeader } from '@/shared/layout/PageHeader';
import { pickOption as pick } from '@/shared/lib/people';
import { AppLink, useGuardedNavigate } from '@/shared/store/navGuard';
import type { MediaKind, MediaSummary } from '@/shared/types/admin';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { MenuButton, type MenuItem } from '@/shared/ui/MenuButton';
import { Pager } from '@/shared/ui/Pager';
import { SearchField } from '@/shared/ui/SearchField';
import { SelectMenuField } from '@/shared/ui/SelectMenu';
import { SummaryTiles, type TileDef } from '@/shared/ui/SummaryTiles';
import { TablePanel } from '@/shared/ui/TablePanel';
import { LoadState, NoMatchState } from '@/shared/ui/States';
import { Tag } from '@/shared/ui/Tag';
import { useCan } from '@/features/auth/components/Can';
import { STATUS_FILTERS, overallTag, statusTag } from '../lib/media';

const SLOT_ICON = { image: 'image', video: 'play_arrow' } as const;
const TILES: TileDef<MediaSummary>[] = [
  { label: t('media.tile_exercises'), icon: 'perm_media', tone: 'accent', value: (s) => s.total },
  { label: t('media.tile_images'), icon: 'image', tone: 'accent', value: (s) => s.images_ready },
  { label: t('media.tile_videos'), icon: 'movie', tone: 'accent', value: (s) => s.videos_ready },
];
const STATUS_OPTS = STATUS_FILTERS.map((s) => ({ value: s, label: t(`media.status_${s}`) }));

/** The column's kind as the icon; the status as tone and text, so it never rests on colour alone. */
function SlotTag({ row, kind }: { row: MediaRow; kind: MediaKind }) {
  const tg = statusTag(row.media[kind].status);
  return <Tag icon={SLOT_ICON[kind]} tone={tg.tone}>{tg.text}</Tag>;
}

function OverallTag({ row }: { row: MediaRow }) {
  const tg = overallTag(row.media);
  return <Tag icon={tg.icon} tone={tg.tone}>{tg.text}</Tag>;
}

/** The ⋯ menu: Open media for every role on this page; exercise and mapping only for roles that may view them. */
function useRowMenu() {
  const go = useGuardedNavigate();
  const canExercise = useCan('exercises', 'view');
  const canMapping = useCan('mapping', 'view');
  return useCallback((r: MediaRow) => {
    const items: MenuItem[] = [{ id: 'media', label: t('media.open_media'), icon: 'perm_media', onSelect: () => go(`/media/${r.exercise_id}`) }];
    if (canExercise) items.push({ id: 'exercise', label: t('media.open_exercise'), icon: 'fitness_center', onSelect: () => go(`/exercises/${r.exercise_id}`) });
    if (canMapping) items.push({ id: 'mapping', label: t('nav.mapping'), icon: 'workflow', onSelect: () => go(`/mapping/${r.exercise_id}`) });
    return <MenuButton iconOnly icon="more_horiz" label={t('exercises.more_actions', { name: r.name })} items={items} />;
  }, [go, canExercise, canMapping]);
}

export function MediaScreen() {
  const [text, setText] = useState('');
  const [status, setStatus] = useState<'' | MediaRow['media']['image']['status']>('');
  const list = usePages('media', (api, o) => api.media.list(o), { status }, { search: text, initialSort: { sort: 'name', order: 'asc' }, numbered: true });
  const rowMenu = useRowMenu();
  const columns = useMemo<Column<MediaRow>[]>(() => [
    { id: 'name', header: t('media.col_exercise'), rowHeader: true, sortable: true, cell: (r) => <AppLink className="lnk" href={`/media/${r.exercise_id}`}>{r.name}</AppLink> },
    { id: 'image', header: t('media.col_image'), sortable: true, cell: (r) => <SlotTag row={r} kind="image" /> },
    { id: 'video', header: t('media.col_video'), sortable: true, cell: (r) => <SlotTag row={r} kind="video" /> },
    { id: 'status', header: t('media.col_status'), cell: (r) => <OverallTag row={r} /> },
    { id: 'actions', header: t('common.col_actions'), cell: rowMenu },
  ], [rowMenu]);
  const clear = () => { setText(''); setStatus(''); };
  return (
    <div className="screen">
      <PageHeader title={t('media.title')} lead={t('media.lead')} />
      <SummaryTiles name="media" load={(api, signal) => api.media.summary({ signal })} tiles={TILES} />
      <TablePanel toolbar={<>
        <SearchField id="md-q" label={t('media.search_label')} placeholder={t('media.search_placeholder')} value={text} onChange={setText} />
        <SelectMenuField filter id="md-st" label={t('media.filter_status')} placeholder={t('common.all')} options={STATUS_OPTS} value={status} onChange={(v) => setStatus(pick(STATUS_FILTERS, v))} />
        {(text || status) && <Button variant="ghost" onClick={clear}>{t('common.clear_filters')}</Button>}
      </>}>
        <LoadState q={list.query} area="media">{(page) => (
          <>
            <DataTable rows={page.items} columns={columns} rowKey={(r) => r.exercise_id} label={t('media.title')}
              server={{ sort: list.sort, onSort: list.sortBy, busy: list.busy }}
              empty={<NoMatchState text={t('media.empty_title')} clearLabel={t('media.empty_action')} onClear={clear} />} />
            <Pager pager={list.pager} />
          </>
        )}</LoadState>
      </TablePanel>
    </div>
  );
}
