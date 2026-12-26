'use client';
/* A routine's exercise table in the program editor: #, the exercise's name, sets / reps / rest inputs (reps are free
   text such as "10–12 per leg") and Remove. Errors sit under their input. */
import type { Dispatch } from 'react';
import { t, tk } from '@/shared/copy';
import { IconButton } from '@/shared/ui/Button';
import { FieldError } from '@/shared/ui/Field';
import { addButtonId, fid, type EditorAction, type RoutineDraft, type RowField } from '../lib/draft';

const ROW_FIELDS: { field: RowField; cls: string; numeric: boolean; max?: number; step?: number }[] = [
  { field: 'sets', cls: 'in-sets', numeric: true, max: 10 },
  { field: 'reps', cls: 'in-reps', numeric: false },
  { field: 'rest_s', cls: 'in-rest', numeric: true, max: 600, step: 15 },
];

interface Props { ri: number; routine: RoutineDraft; errors: Record<string, string>; dispatch: Dispatch<EditorAction> }

export function RoutineExercises({ ri, routine, errors, dispatch }: Props) {
  const base = `routines[${ri}]`;
  const fieldLabel: Record<RowField, string> = { sets: t('programs.fields.sets'), reps: t('programs.fields.reps'), rest_s: t('programs.fields.rest_s') };
  if (!routine.exercises.length) return <p className="muted">{t('common.none')}</p>;
  return (
    <div className="tbl-wrap">
      <table className="tbl routine-tbl" aria-label={routine.name || t('programs.fields.routine_exercises')}>
        <thead>
          <tr>
            <th scope="col" className="num">{t('programs.fields.col_position')}</th>
            <th scope="col">{t('programs.fields.col_exercise')}</th>
            <th scope="col">{fieldLabel.sets}</th>
            <th scope="col">{fieldLabel.reps}</th>
            <th scope="col">{fieldLabel.rest_s}</th>
            <th scope="col">{t('common.col_actions')}</th>
          </tr>
        </thead>
        <tbody>
          {routine.exercises.map((row, ei) => (
            <tr key={row.key}>
              <td className="num">{ei + 1}</td>
              <th scope="row">{row.name}</th>
              {ROW_FIELDS.map(({ field, cls, numeric, max, step }) => {
                const path = `${base}.exercises[${ei}].${field}`;
                const err = errors[path];
                return (
                  <td key={field}>
                    <input id={fid(path)} className={`in ${cls}`} type={numeric ? 'number' : 'text'} inputMode={numeric ? 'numeric' : undefined}
                      min={numeric ? 0 : undefined} max={max} step={step} maxLength={numeric ? undefined : 40} value={row[field]} placeholder={tk(`programs.placeholders.${field}`)}
                      aria-label={`${fieldLabel[field]}, ${row.name}`} aria-invalid={err ? true : undefined} aria-describedby={err ? `${fid(path)}-e` : undefined}
                      onChange={(e) => dispatch({ type: 'row', ri, ei, field, value: e.target.value })} />
                    {err && <FieldError id={`${fid(path)}-e`}>{err}</FieldError>}
                  </td>
                );
              })}
              <td>
                <IconButton icon="delete" danger label={t('programs.fields.remove_exercise', { name: row.name })} title={t('programs.fields.remove_exercise', { name: row.name })}
                  onClick={() => { dispatch({ type: 'remove_exercise', ri, ei }); document.getElementById(addButtonId(ri))?.focus(); }} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
