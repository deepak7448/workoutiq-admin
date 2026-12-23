'use client';
/* One routine of the program editor: name, focus, the estimated minutes (labelled an estimate) and its exercises
   (sets / reps / rest per row), plus "Add exercise". Memoised: an edit elsewhere in the form doesn't re-render it.
   Exercise names come from the id Map built once by the form (never a .find per row). */
import { memo, useState, type Dispatch } from 'react';
import { t } from '@/shared/copy';
import { Button, IconButton } from '@/shared/ui/Button';
import { FieldError, SelectField, TextField, type Option } from '@/shared/ui/Field';
import { Tag } from '@/shared/ui/Tag';
import { addSelectId, fid, routineMinutes, type EditorAction, type ExerciseLite, type RoutineDraft, type RowField } from '../lib/draft';

interface Props {
  ri: number;
  routine: RoutineDraft;
  canRemove: boolean;
  exById: Map<string, ExerciseLite>;
  exOptions: Option[];
  /** Field path -> message, only this routine's paths. */
  errors: Record<string, string>;
  dispatch: Dispatch<EditorAction>;
  onRemoved: () => void;
}

const ROW_FIELDS: { field: RowField; cls: string; numeric: boolean }[] = [
  { field: 'sets', cls: 'in-sets', numeric: true },
  { field: 'reps', cls: 'in-reps', numeric: false },
  { field: 'rest_s', cls: 'in-rest', numeric: true },
];

function RoutineCardImpl({ ri, routine, canRemove, exById, exOptions, errors, dispatch, onRemoved }: Props) {
  const [pick, setPick] = useState('');
  const [pickErr, setPickErr] = useState(false);
  const label = routine.name || String(ri + 1);
  const base = `routines[${ri}]`;
  const minutes = routineMinutes(routine);
  const fieldLabel: Record<RowField, string> = { sets: t('programs.fields.sets'), reps: t('programs.fields.reps'), rest_s: t('programs.fields.rest_s') };

  const add = () => {
    const ex = exById.get(pick);
    if (!ex) { setPickErr(true); document.getElementById(addSelectId(ri))?.focus(); return; }
    dispatch({ type: 'add_exercise', ri, ex });
    setPick('');
    setPickErr(false);
  };

  return (
    <section className="card routine" data-routine={ri} aria-labelledby={`${fid(base)}-h`}>
      <h3 className="sr-only" id={`${fid(base)}-h`}>{label}</h3>
      <div className="form-grid-3">
        <TextField id={fid(`${base}.name`)} label={t('programs.fields.routine_name')} required value={routine.name} error={errors[`${base}.name`]}
          onChange={(e) => dispatch({ type: 'routine', ri, field: 'name', value: e.target.value })} maxLength={80} />
        <TextField id={fid(`${base}.focus`)} label={t('programs.fields.routine_focus')} value={routine.focus}
          onChange={(e) => dispatch({ type: 'routine', ri, field: 'focus', value: e.target.value })} maxLength={60} />
        <div className="fld">
          <span className="lbl">{t('programs.fields.routine_minutes')}</span>
          <p className="row-x"><b className="mono">{t('programs.fields.minutes_value', { n: minutes })}</b><Tag>{t('nutrition.estimate_tag')}</Tag></p>
          <p className="help">{t('programs.fields.routine_minutes_helper')}</p>
        </div>
      </div>

      <h4 className="cap routine-sub">{t('programs.fields.routine_exercises')}</h4>
      {routine.exercises.length ? (
        <div className="tbl-wrap">
          <table className="tbl" aria-label={routine.name || t('programs.fields.routine_exercises')}>
            <thead>
              <tr>
                <th scope="col">{t('programs.fields.routine_exercises')}</th>
                <th scope="col">{fieldLabel.sets}</th>
                <th scope="col">{fieldLabel.reps}</th>
                <th scope="col">{fieldLabel.rest_s}</th>
                <th scope="col">{t('common.col_actions')}</th>
              </tr>
            </thead>
            <tbody>
              {routine.exercises.map((row, ei) => {
                const name = exById.get(row.exercise_id)?.name ?? row.exercise_id;
                return (
                  <tr key={row.key}>
                    <th scope="row">{name}</th>
                    {ROW_FIELDS.map(({ field, cls, numeric }) => {
                      const path = `${base}.exercises[${ei}].${field}`;
                      const err = errors[path];
                      return (
                        <td key={field}>
                          <input id={fid(path)} className={`in ${cls}`} type={numeric ? 'number' : 'text'} inputMode={numeric ? 'numeric' : undefined}
                            min={numeric ? 0 : undefined} max={field === 'sets' ? 10 : field === 'rest_s' ? 600 : undefined} step={field === 'rest_s' ? 15 : undefined}
                            maxLength={numeric ? undefined : 40} value={row[field]} aria-label={`${fieldLabel[field]}, ${name}`}
                            aria-invalid={err ? true : undefined} aria-describedby={err ? `${fid(path)}-e` : undefined}
                            onChange={(e) => dispatch({ type: 'row', ri, ei, field, value: e.target.value })} />
                          {err && <FieldError id={`${fid(path)}-e`}>{err}</FieldError>}
                        </td>
                      );
                    })}
                    <td>
                      <IconButton icon="close" label={t('programs.fields.remove_exercise', { name })}
                        onClick={() => { dispatch({ type: 'remove_exercise', ri, ei }); document.getElementById(addSelectId(ri))?.focus(); }} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="muted">{t('common.none')}</p>}

      <div className="toolbar routine-add">
        <SelectField id={addSelectId(ri)} label={t('programs.fields.add_exercise')} options={exOptions} value={pick}
          error={pickErr ? t('programs.validation.choose_exercise') : errors[`${base}.exercises`]}
          onChange={(e) => { setPick(e.target.value); setPickErr(false); }} className="in-pick" />
        <Button icon="add" onClick={add} aria-label={t('programs.fields.add_exercise_to', { name: label })}>{t('common.add')}</Button>
        {canRemove && (
          <Button variant="ghost" icon="delete" onClick={() => { dispatch({ type: 'remove_routine', ri }); onRemoved(); }}>
            {t('programs.fields.remove_routine', { name: label })}
          </Button>
        )}
      </div>
    </section>
  );
}

export const RoutineCard = memo(RoutineCardImpl);
