'use client';
/* Muscle mapping (prototype 5): pick an exercise (each one has its own URL, /mapping/[exerciseId]), then edit its
   primary and secondary muscles with the 3D preview beside them. */
import { useMemo } from 'react';
import { t } from '@/shared/copy';
import type { AdminApi } from '@/shared/lib/api';
import { useQuery } from '@/shared/lib/api/query';
import { isSafeId } from '@/shared/lib/ids';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useGuardedNavigate } from '@/shared/store/navGuard';
import { SelectField } from '@/shared/ui/Field';
import { EmptyState, LoadState } from '@/shared/ui/States';
import { MappingEditor } from './MappingEditor';
import { MappingPreview } from './MappingPreview';

const NONE: string[] = [];
const loadExercises = (api: AdminApi, signal: AbortSignal) => api.exercises.all({ signal });

export function MappingScreen({ exerciseId }: { exerciseId: string | null }) {
  const q = useQuery('mapping:exercises', loadExercises);
  const go = useGuardedNavigate();
  const id = exerciseId && isSafeId(exerciseId) ? exerciseId : null;
  const options = useMemo(() => (q.data ?? []).map((e) => ({ value: e.id, label: e.status === 'draft' ? `${e.name} (${t('common.draft_tag')})` : e.name })), [q.data]);
  const known = useMemo(() => new Set(options.map((o) => o.value)), [options]);

  return (
    <div className="screen">
      <PageHeader title={t('mapping.title')} lead={t('mapping.picker_note')} />
      <LoadState q={q} area="mapping" shape="cards">
        {() => (
          <>
            <div className="toolbar pick-bar">
              <SelectField id="map-ex" label={t('mapping.choose_exercise')} placeholder={t('mapping.choose_exercise')} options={options} value={id && known.has(id) ? id : ''}
                onChange={(e) => go(e.target.value ? `/mapping/${encodeURIComponent(e.target.value)}` : '/mapping')} />
            </div>
            {id && known.has(id) ? <MappingEditor key={id} exerciseId={id} /> : (
              <div className="cols-3">
                <EmptyState text={t('mapping.choose_exercise_empty')} />
                <MappingPreview primary={NONE} secondary={NONE} />
              </div>
            )}
          </>
        )}
      </LoadState>
    </div>
  );
}
