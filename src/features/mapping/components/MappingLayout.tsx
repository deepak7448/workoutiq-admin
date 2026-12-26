'use client';
/* The mapping page's two cards (user mockup 2026-12-26). Left: the steps, the exercise picker (each exercise has its
   own URL, /mapping/[exerciseId]; the picker searches the server 25 at a time) and the step's content. Right: the
   preview of the mapped muscles. */
import type { ReactNode } from 'react';
import { t } from '@/shared/copy';
import type { AdminApi } from '@/shared/lib/api';
import type { ListQuery } from '@/shared/lib/api/types';
import { draftLabel } from '@/shared/lib/format';
import { useGuardedNavigate } from '@/shared/store/navGuard';
import type { AdminExercise } from '@/shared/types/admin';
import { SearchPicker } from '@/shared/ui/SearchPicker';
import { MappingPreview } from './MappingPreview';
import { MappingSteps } from './MappingSteps';

const searchExercises = (api: AdminApi, o: ListQuery) => api.exercises.list(o);
const exerciseLabel = (e: AdminExercise) => draftLabel(e.name, e.status === 'draft');

interface Props {
  /** The chosen exercise's name ('' while none is loaded). */
  exerciseName: string;
  /** An exercise is chosen: step 2 is the current step. */
  chosen: boolean;
  primary: string[];
  secondary: string[];
  children: ReactNode;
}

export function MappingLayout({ exerciseName, chosen, primary, secondary, children }: Props) {
  const go = useGuardedNavigate();
  return (
    <div className="cols-3 map-layout">
      <div className="card map-main">
        <MappingSteps chosen={chosen} />
        <SearchPicker id="map-ex" name="pick:exercises" full label={t('mapping.choose_exercise')} placeholder={t('mapping.exercise_placeholder')}
          value={exerciseName} search={searchExercises} optionKey={(e) => e.id} optionLabel={exerciseLabel}
          onPick={(e) => go(`/mapping/${encodeURIComponent(e.id)}`)} />
        {children}
      </div>
      <MappingPreview primary={primary} secondary={secondary} />
    </div>
  );
}
