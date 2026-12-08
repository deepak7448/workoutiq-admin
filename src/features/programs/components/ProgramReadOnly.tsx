'use client';
/* What a role without programs.edit sees: every value as text (ReadOnlyField), the week as a list and each routine
   as a plain table. No inputs, no Save. */
import { useMemo } from 'react';
import { t, tk } from '@/shared/copy';
import { human } from '@/shared/lib/format';
import { Card } from '@/shared/ui/Card';
import { ReadOnlyField } from '@/shared/ui/Field';
import { NoteBox } from '@/shared/ui/States';
import { Tag } from '@/shared/ui/Tag';
import type { AdminProgram } from '@/shared/types/admin';
import type { ExerciseLite } from '../lib/draft';

export function ProgramReadOnly({ program: p, exById, categoryName }: { program: AdminProgram; exById: Map<string, ExerciseLite>; categoryName: string }) {
  const routineName = useMemo(() => new Map(p.routines.map((r) => [r.id, r.name || r.id])), [p.routines]);
  return (
    <>
      <NoteBox icon="visibility">{t('common.read_only_note')}</NoteBox>
      <div className="form-grid sec-sm">
        <ReadOnlyField label={t('programs.fields.name')}>{p.name}</ReadOnlyField>
        <ReadOnlyField label={t('programs.fields.category')}>{categoryName}</ReadOnlyField>
        <ReadOnlyField label={t('programs.fields.level')}>{human(p.level)}</ReadOnlyField>
        <ReadOnlyField label={t('programs.fields.weeks')}>{p.weeks == null ? '' : String(p.weeks)}</ReadOnlyField>
        <ReadOnlyField label={t('programs.fields.days_per_week')}>{String(p.days_per_week)}</ReadOnlyField>
        <ReadOnlyField label={t('programs.fields.access')}>{p.access === 'premium' ? t('programs.access_premium') : t('programs.access_free')}</ReadOnlyField>
        <ReadOnlyField label={t('programs.fields.description')} full>{p.description}</ReadOnlyField>
        <ReadOnlyField label={t('programs.fields.schedule')} full>
          <ul className="ro-week">
            {p.schedule.map((s) => (
              <li key={s.day}><b>{tk(`programs.fields.day_${s.day}`)}</b> {s.routine_id ? routineName.get(s.routine_id) ?? s.routine_id : t('programs.fields.rest_day')}</li>
            ))}
          </ul>
        </ReadOnlyField>
      </div>
      <h2 className="h3 sec-sm">{t('programs.fields.routines')}</h2>
      {p.routines.map((r) => (
        <Card key={r.id} title={r.name} titleLevel={3} className="routine" actions={<><b className="mono">{t('programs.fields.minutes_value', { n: r.estimated_minutes })}</b><Tag>{t('nutrition.estimate_tag')}</Tag></>}>
          {r.focus && <p className="muted">{r.focus}</p>}
          <div className="tbl-wrap">
            <table className="tbl" aria-label={r.name}>
              <thead>
                <tr>
                  <th scope="col">{t('programs.fields.routine_exercises')}</th>
                  <th scope="col" className="num th-num">{t('programs.fields.sets')}</th>
                  <th scope="col">{t('programs.fields.reps')}</th>
                  <th scope="col" className="num th-num">{t('programs.fields.rest_s')}</th>
                </tr>
              </thead>
              <tbody>
                {r.exercises.map((e, i) => (
                  <tr key={`${e.exercise_id}-${i}`}>
                    <th scope="row">{exById.get(e.exercise_id)?.name ?? e.exercise_id}</th>
                    <td className="num">{e.sets}</td>
                    <td>{e.reps}</td>
                    <td className="num">{e.rest_s}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ))}
    </>
  );
}
