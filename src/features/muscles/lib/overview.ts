/* The Muscles & groups overview, from data the server already sends (no endpoint of its own, user 2026-12-25): the
   groups list (each with its muscle count) and the per-muscle exercise counts (muscles.summary). The summary tiles and
   the group cards read it. An exercise counts for a muscle when it maps it (primary or secondary) and isn't archived. */
import { t } from '@/shared/copy';
import type { AdminApi } from '@/shared/lib/api';
import { useQuery } from '@/shared/lib/api/query';
import type { AdminMuscleGroup } from '@/shared/lib/api/types';
import type { TileDef } from '@/shared/ui/SummaryTiles';

export interface MuscleOverview {
  muscles: number;
  /** Muscles no exercise maps yet. */
  unmapped: number;
  /** % of muscles with at least one exercise, rounded down. */
  coverage_pct: number;
  groups: AdminMuscleGroup[];
}

export const OVERVIEW_NAME = 'muscles:overview';

export async function loadOverview(api: AdminApi, signal: AbortSignal): Promise<MuscleOverview> {
  const [groups, summary] = await Promise.all([api.muscles.groups({ signal }), api.muscles.summary({ signal })]);
  const counts = Object.values(summary);
  const unmapped = counts.filter((c) => c.exercises === 0).length;
  const muscles = counts.length;
  return { muscles, unmapped, coverage_pct: muscles ? Math.floor(((muscles - unmapped) * 100) / muscles) : 0, groups };
}

// The same cache key SummaryTiles uses for OVERVIEW_NAME, so the tiles and group cards share one load; a change
// anywhere (a group created, renamed or deleted) re-reads it once for both.
export const useOverview = () => useQuery(`${OVERVIEW_NAME}:summary`, loadOverview);

export const OVERVIEW_TILES: TileDef<MuscleOverview>[] = [
  { label: t('muscles.kpi_muscles'), icon: 'accessibility_new', tone: 'accent', value: (o) => o.muscles },
  { label: t('muscles.kpi_groups'), icon: 'layers', tone: 'violet', value: (o) => o.groups.length },
  { label: t('muscles.kpi_unmapped'), icon: 'fitness_center', tone: 'gold', value: (o) => o.unmapped },
  { label: t('muscles.kpi_coverage'), icon: 'workflow', tone: 'green', unit: '%', value: (o) => o.coverage_pct },
];
