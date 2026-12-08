'use client';
/* One exercise's media (prototype 7a): the Image and Video slots side by side. */
import { useMemo } from 'react';
import { t } from '@/shared/copy';
import { IS_DEMO, type AdminApi } from '@/shared/lib/api';
import { useQuery } from '@/shared/lib/api/query';
import { isSafeId } from '@/shared/lib/ids';
import { PageHeader } from '@/shared/layout/PageHeader';
import type { Crumb } from '@/shared/layout/Breadcrumbs';
import { NotFoundState, LoadState, NoteBox } from '@/shared/ui/States';
import { MEDIA_KINDS } from '../lib/media';
import { MediaSlotCard } from './MediaSlotCard';

const load = (id: string) => async (api: AdminApi, signal: AbortSignal) => {
  const [row, lookups] = await Promise.all([api.media.get(id, { signal }), api.lookups({ signal })]);
  return { row, lookups };
};
const crumbs = (title: string): Crumb[] => [{ label: t('media.title'), href: '/media' }, { label: title }];

export function MediaDetail({ id }: { id: string }) {
  const valid = isSafeId(id);
  const fetcher = useMemo(() => load(id), [id]);
  const q = useQuery(valid ? `media:${id}` : null, fetcher);
  const title = q.data?.row.name ?? t('media.title');
  return (
    <div className="screen">
      <PageHeader title={title} crumbs={crumbs(title)} />
      {!valid ? <NotFoundState area="media" back="/media" /> : (
        <LoadState q={q} area="media" shape="cards" back="/media">
          {({ row, lookups }) => (
            <div className="stack">
              {IS_DEMO && <NoteBox icon="science">{t('media.demo_note')}</NoteBox>}
              <div className="cols">
                {MEDIA_KINDS.map((k) => (
                  <MediaSlotCard key={k} exerciseId={row.exercise_id} exerciseName={row.name} kind={k} slot={row.media[k]} lookups={lookups} />
                ))}
              </div>
            </div>
          )}
        </LoadState>
      )}
    </div>
  );
}
