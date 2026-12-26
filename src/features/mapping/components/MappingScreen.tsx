'use client';
/* Muscle mapping (prototype 5, user mockup 2026-12-26): choose an exercise, then edit its primary and secondary
   muscles with the 3D preview beside them. An unknown id in the URL says so (MappingEditor). */
import { t } from '@/shared/copy';
import { isSafeId } from '@/shared/lib/ids';
import { PageHeader } from '@/shared/layout/PageHeader';
import { EmptyState } from '@/shared/ui/States';
import { NO_MUSCLES } from '../lib/rules';
import { MappingEditor } from './MappingEditor';
import { MappingLayout } from './MappingLayout';

export function MappingScreen({ exerciseId }: { exerciseId: string | null }) {
  const id = exerciseId && isSafeId(exerciseId) ? exerciseId : null;
  return (
    <div className="screen">
      <PageHeader title={t('mapping.title')} lead={t('mapping.lead')} />
      {id ? <MappingEditor key={id} exerciseId={id} /> : (
        <MappingLayout exerciseName="" chosen={false} primary={NO_MUSCLES} secondary={NO_MUSCLES}>
          <div className="map-empty">
            <EmptyState icon="fitness_center" tone="accent" title={t('mapping.empty_title')} text={t('mapping.empty_body')} />
          </div>
        </MappingLayout>
      )}
    </div>
  );
}
