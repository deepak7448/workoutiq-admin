'use client';
/* Exercise media list (prototype 7): every exercise with its image and video slot status. */
import { useEffect, useMemo, useState } from 'react';
import { t, tn } from '@/shared/copy';
import { useDebounced } from '@/shared/hooks/useDebounced';
import type { AdminApi } from '@/shared/lib/api';
import type { MediaRow } from '@/shared/lib/api/types';
import { useQuery } from '@/shared/lib/api/query';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useAnnounce } from '@/shared/store/announce';
import { AppLink } from '@/shared/store/navGuard';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { SelectField } from '@/shared/ui/Field';
import { SearchField } from '@/shared/ui/SearchField';
import { EmptyState, LoadState } from '@/shared/ui/States';
import { Tag } from '@/shared/ui/Tag';
import { STATUS_FILTERS, filterMedia, statusTag, type SlotShown } from '../lib/media';

const load = (api: AdminApi, signal: AbortSignal) => api.media.list({ signal });

function SlotTag({ s }: { s: SlotShown }) {
  const tg = statusTag(s);
  return <Tag icon={tg.icon} tone={tg.tone}>{tg.text}</Tag>;
}

const COLUMNS: Column<MediaRow>[] = [
  { id: 'name', header: t('media.col_exercise'), rowHeader: true, sortValue: (r) => r.name, cell: (r) => <AppLink className="lnk" href={`/media/${r.exercise_id}`}>{r.name}</AppLink> },
  { id: 'image', header: t('media.col_image'), sortValue: (r) => r.media.image.status, cell: (r) => <SlotTag s={r.media.image.status} /> },
  { id: 'video', header: t('media.col_video'), sortValue: (r) => r.media.video.status, cell: (r) => <SlotTag s={r.media.video.status} /> },
];

export function MediaScreen() {
  const q = useQuery('media:list', load);
  return (
    <div className="screen">
      <PageHeader title={t('media.title')} lead={t('media.pending_note')} />
      <LoadState q={q} area="media">{(rows) => <MediaList rows={rows} />}</LoadState>
    </div>
  );
}

function MediaList({ rows }: { rows: MediaRow[] }) {
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');
  const qText = useDebounced(text);
  const say = useAnnounce();
  const list = useMemo(() => filterMedia(rows, qText, status), [rows, qText, status]);
  const filtered = Boolean(qText.trim() || status);
  useEffect(() => { if (filtered) say(tn('common.results_announce', list.length)); }, [filtered, list.length, say]);
  const clear = () => { setText(''); setStatus(''); };
  const statusOpts = useMemo(() => STATUS_FILTERS.map((s) => ({ value: s, label: t(`media.status_${s}`) })), []);
  return (
    <>
      <div className="toolbar">
        <SearchField id="md-q" label={t('media.search_label')} placeholder={t('exercises.search_placeholder')} value={text} onChange={setText} />
        <SelectField id="md-st" label={t('media.filter_status')} placeholder={t('common.all')} options={statusOpts} value={status} onChange={(e) => setStatus(e.target.value)} />
        {(text || status) && <Button variant="ghost" onClick={clear}>{t('common.clear_filters')}</Button>}
      </div>
      <DataTable rows={list} total={rows.length} columns={COLUMNS} rowKey={(r) => r.exercise_id} label={t('media.title')}
        empty={<EmptyState icon="search" text={t('media.empty_title')} action={<Button onClick={clear}>{t('media.empty_action')}</Button>} />} />
    </>
  );
}
