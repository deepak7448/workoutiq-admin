'use client';
/* The Exercises list as cards (the grid view): the same page of rows as the table, each with its name (the link),
   category and type, difficulty, status and media, and the selection checkbox when bulk actions are allowed. */
import { t } from '@/shared/copy';
import { human } from '@/shared/lib/format';
import { AppLink } from '@/shared/store/navGuard';
import type { AdminExercise } from '@/shared/types/admin';
import { Checkbox } from '@/shared/ui/Choice';
import type { Selection } from '@/shared/ui/DataTable';
import { StatusTag, Tag } from '@/shared/ui/Tag';
import { MediaIcons } from './MediaIcons';

export function ExerciseGrid({ rows, selection, busy }: { rows: AdminExercise[]; selection?: Selection<AdminExercise>; busy?: boolean }) {
  const toggle = (id: string, on: boolean) => {
    if (!selection) return;
    const next = new Set(selection.selected);
    if (on) next.add(id); else next.delete(id);
    selection.onChange(next);
  };
  return (
    <ul className="item-grid" aria-label={t('exercises.title')} aria-busy={busy || undefined}>
      {rows.map((e) => (
        <li key={e.id} className="item-card" data-selected={selection?.selected.has(e.id) || undefined}>
          <div className="item-card-head">
            <AppLink className="lnk" href={`/exercises/${e.id}`}>{e.name}</AppLink>
            {selection && <Checkbox label={<span className="sr-only">{selection.rowLabel(e)}</span>} checked={selection.selected.has(e.id)} onChange={(on) => toggle(e.id, on)} />}
          </div>
          <p className="muted">{human(e.category)} · {human(e.exercise_type)}</p>
          <div className="row-x">
            <Tag>{human(e.difficulty)}</Tag>
            <StatusTag status={e.status} />
            <MediaIcons media={e.media} />
          </div>
        </li>
      ))}
    </ul>
  );
}
