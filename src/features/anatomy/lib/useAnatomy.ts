'use client';
/* The data every anatomy screen needs: both models (versions, manifests, mappings), the muscle list (names, views)
   and lookups (staff names, upload limits). One query, so one LoadState covers the screen; saves re-read it. */
import { useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@/shared/lib/api/query';
import { currentVersion, versionOf } from '@/shared/lib/domain/anatomy';
import type { ModelState, ModelVersion, Muscle } from '@/shared/types/admin';
import type { Lookups } from '@/shared/lib/api/types';
import type { BodyModel, Id } from '@/shared/types/data';
import { parseAnatomyParams, type AnatomyParams } from './params';

export interface AnatomyBase { models: Record<BodyModel, ModelState>; muscles: Muscle[]; lookups: Lookups }

export function useAnatomyBase() {
  return useQuery<AnatomyBase>('anatomy:base', async (api, signal) => {
    const [models, muscles, lookups] = await Promise.all([
      api.anatomy.models({ signal }), api.muscles.list({ signal }), api.lookups({ signal }),
    ]);
    return { models, muscles, lookups };
  });
}

export function useAnatomyParams(): AnatomyParams {
  const sp = useSearchParams();
  return useMemo(() => parseAnatomyParams(sp), [sp]);
}

/** Muscle id -> display name / record, indexed once. */
export function useMuscleIndex(muscles: Muscle[]) {
  return useMemo(() => {
    const byId = new Map(muscles.map((m) => [m.id, m]));
    const name = (id: Id) => byId.get(id)?.display_name ?? id;
    return { byId, name };
  }, [muscles]);
}

/** The version shown on Manifest and Mesh-ID mapping: the picked one when it exists, else the live one. */
export function shownVersion(md: ModelState, picked: number | null): ModelVersion {
  return (picked != null ? versionOf(md, picked) : null) ?? currentVersion(md);
}
