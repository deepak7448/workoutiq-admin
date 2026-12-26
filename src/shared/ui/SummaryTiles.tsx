'use client';
/* The stat tiles over a list (API.md §19 "List summaries"): every number is the server's count for the list, re-read
   after any change. While they load the tiles keep their place (grey bars); if they can't load they stay out of the
   way (the list below shows its own state). */
import type { AdminApi } from '@/shared/lib/api';
import { useQuery } from '@/shared/lib/api/query';
import { StatTile } from './Card';
import type { IconName, Tone } from './Icon';

export interface TileDef<T> { label: string; icon: IconName; tone?: Tone; unit?: string; value: (summary: T) => number }

export function SummaryTiles<T>({ name, load, tiles }: { name: string; load: (api: AdminApi, signal: AbortSignal) => Promise<T>; tiles: TileDef<T>[]}) {
  const q = useQuery(`${name}:summary`, load);
  if (q.status === 'error') return null;
  const data = q.data;
  return (
    <div className="tiles list-tiles" aria-busy={data === undefined || undefined}>
      {tiles.map((tile) => (data === undefined
        ? <div key={tile.label} className="card sk-tile" aria-hidden="true"><i className="sk sk-ico" /><div><i className="sk sk-lead" /><i className="sk sk-num" /></div></div>
        : <StatTile key={tile.label} icon={tile.icon} tone={tile.tone} value={tile.value(data)} unit={tile.unit} label={tile.label} />))}
    </div>
  );
}
