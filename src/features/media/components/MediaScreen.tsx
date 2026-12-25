'use client';
/* Exercise media list (prototype 7): every exercise with its image and video slot status. The server searches,
   filters, sorts and sends 25 rows a page (usePages + Pager). */
import { useState } from 'react';
import { t } from '@/shared/copy';
import { usePages } from '@/shared/hooks/usePages';
import type { MediaRow } from '@/shared/lib/api/types';
import { PageHeader } from '@/shared/layout/PageHeader';
import { pickOption as pick } from '@/shared/lib/people';
import { AppLink } from '@/shared/store/navGuard';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { SelectField } from '@/shared/ui/Field';
import { Pager } from '@/shared/ui/Pager';
import { SearchField } from '@/shared/ui/SearchField';
import { TablePanel } from '@/shared/ui/TablePanel';
import { LoadState, NoMatchState } from '@/shared/ui/States';
import { Tag } from '@/shared/ui/Tag';
import { STATUS_FILTERS, statusTag, type SlotShown } from '../lib/media';

function SlotTag({ s }: { s: SlotShown }) {
  const tg = statusTag(s);
  return <Tag icon={tg.icon} tone={tg.tone}>{tg.text}</Tag>;
}

const COLUMNS: Column<MediaRow>[] = [
  { id: 'name', header: t('media.col_exercise'), rowHeader: true, sortable: true, cell: (r) => <AppLink className="lnk" href={`/media/${r.exercise_id}`}>{r.name}</AppLink> },
  { id: 'image', header: t('media.col_image'), sortable: true, cell: (r) => <SlotTag s={r.media.image.status} /> },
  { id: 'video', header: t('media.col_video'), sortable: true, cell: (r) => <SlotTag s={r.media.video.status} /> },
];
const STATUS_OPTS = STATUS_FILTERS.map((s) => ({ value: s, label: t(`media.status_${s}`) }));

export function MediaScreen() {
  const [text, setText] = useState('');
  const [status, setStatus] = useState<'' | MediaRow['media']['image']['status']>('');
  const list = usePages('media', (api, o) => api.media.list(o), { status }, { search: text, initialSort: { sort: 'name', order: 'asc' } });
  const clear = () => { setText(''); setStatus(''); };
  return (
    <div className="screen">
      <PageHeader title={t('media.title')} lead={t('media.pending_note')} />
      <TablePanel toolbar={<>
        <SearchField id="md-q" label={t('media.search_label')} placeholder={t('exercises.search_placeholder')} value={text} onChange={setText} />
        <SelectField id="md-st" label={t('media.filter_status')} placeholder={t('common.all')} options={STATUS_OPTS} value={status} onChange={(e) => setStatus(pick(STATUS_FILTERS, e.target.value))} />
        {(text || status) && <Button variant="ghost" onClick={clear}>{t('common.clear_filters')}</Button>}
      </>}>
        <LoadState q={list.query} area="media">{(page) => (
          <>
            <DataTable rows={page.items} columns={COLUMNS} rowKey={(r) => r.exercise_id} label={t('media.title')}
              server={{ sort: list.sort, onSort: list.sortBy, busy: list.busy }}
              empty={<NoMatchState text={t('media.empty_title')} clearLabel={t('media.empty_action')} onClear={clear} />} />
            <Pager pager={list.pager} />
          </>
        )}</LoadState>
      </TablePanel>
    </div>
  );
}
