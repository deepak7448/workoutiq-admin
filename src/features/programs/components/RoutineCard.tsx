'use client';
/* One routine of the program editor as an accordion row (user mockup 2026-12-26). The head: the open/close chevron,
   the name and the focus as inputs that look like plain text, the estimated minutes ("~40 min", an estimate: said in
   its tooltip and to screen readers), the exercise count when closed, Duplicate and Remove. Open: "Exercises (N)" with
   "Add exercise", which shows the exercise picker (a pick adds the row with the exercise's recommended sets, reps and
   rest, and hides the picker again), and the exercise table. Memoised: an edit elsewhere doesn't re-render it. */
import { memo, useEffect, useState, type Dispatch, type KeyboardEvent } from 'react';
import { t, tn } from '@/shared/copy';
import type { AdminApi } from '@/shared/lib/api';
import type { ListQuery } from '@/shared/lib/api/types';
import { draftLabel } from '@/shared/lib/format';
import type { AdminExercise } from '@/shared/types/admin';
import { Button, IconButton } from '@/shared/ui/Button';
import { FieldError } from '@/shared/ui/Field';
import { Icon } from '@/shared/ui/Icon';
import { SearchPicker } from '@/shared/ui/SearchPicker';
import { addButtonId, addPickerId, fid, routineMinutes, toExerciseLite, type EditorAction, type RoutineDraft } from '../lib/draft';
import { RoutineExercises } from './RoutineExercises';

interface Props {
  ri: number;
  routine: RoutineDraft;
  canRemove: boolean;
  /** Field path -> message, only this routine's paths. */
  errors: Record<string, string>;
  dispatch: Dispatch<EditorAction>;
  /** Moves focus to the element with this id after the next render. */
  focusAfter: (id: string) => void;
}

const searchExercises = (api: AdminApi, o: ListQuery) => api.exercises.list(o);
const exerciseLabel = (e: AdminExercise) => draftLabel(e.name, e.status === 'draft');

function RoutineCardImpl({ ri, routine, canRemove, errors, dispatch, focusAfter }: Props) {
  const base = `routines[${ri}]`;
  const nameId = fid(`${base}.name`);
  const nameError = errors[`${base}.name`];
  const exercisesError = errors[`${base}.exercises`];
  // the first routine and one added here start open
  const [expanded, setExpanded] = useState(ri === 0 || routine.isNew);
  const [adding, setAdding] = useState(false);
  // the name sits in the head; any other error on screen keeps the routine open so it (and its summary link) is reachable
  const open = expanded || Object.keys(errors).some((path) => path !== `${base}.name`);
  // the picker is also the "add at least one exercise" error's target, so it shows while that error does
  const showPicker = open && (adding || Boolean(exercisesError));
  const label = routine.name || String(ri + 1);
  const bodyId = `${fid(base)}-body`;
  const count = routine.exercises.length;
  const minutes = routineMinutes(routine);

  useEffect(() => {
    if (adding) document.getElementById(addPickerId(ri))?.focus();
  }, [adding, ri]);

  const closePicker = () => {
    setAdding(false);
    document.getElementById(addButtonId(ri))?.focus();
  };
  // the picker's own Escape (closing its list) stops there; an Escape that reaches here hides the picker
  const onPickerKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closePicker(); };
  const duplicate = () => {
    dispatch({ type: 'duplicate_routine', ri, name: t('programs.fields.routine_copy_name', { name: label }) });
    focusAfter(fid(`routines[${ri + 1}].name`));
  };
  const remove = () => {
    dispatch({ type: 'remove_routine', ri });
    focusAfter(fid('routines'));
  };

  return (
    <section className="routine-row" data-routine={ri} aria-labelledby={`${fid(base)}-h`}>
      <div className="routine-head">
        <h3 className="routine-title">
          <button type="button" className="routine-toggle" id={`${fid(base)}-h`} aria-label={label} aria-expanded={open}
            aria-controls={open ? bodyId : undefined} onClick={() => setExpanded(!open)}>
            <Icon name="expand_more" />
          </button>
        </h3>
        <input id={nameId} className="in-plain routine-name" value={routine.name} maxLength={80} required aria-label={t('programs.fields.routine_name')}
          placeholder={t('programs.fields.routine_name')} aria-invalid={nameError ? true : undefined} aria-describedby={nameError ? `${nameId}-e` : undefined}
          onChange={(e) => dispatch({ type: 'routine', ri, field: 'name', value: e.target.value })} />
        <div className="routine-meta">
          <label className="routine-focus">
            <span aria-hidden="true">{t('programs.fields.routine_focus_prefix')}</span>
            <input id={fid(`${base}.focus`)} className="in-plain" value={routine.focus} maxLength={60} aria-label={t('programs.fields.routine_focus')}
              placeholder={t('programs.fields.focus_placeholder')} onChange={(e) => dispatch({ type: 'routine', ri, field: 'focus', value: e.target.value })} />
          </label>
          <span title={t('programs.fields.routine_minutes_helper')}>
            <Icon name="schedule" size="sm" />
            <span aria-hidden="true">{t('programs.fields.minutes_estimate', { n: minutes })}</span>
            <span className="sr-only">{t('programs.fields.minutes_estimate_sr', { n: minutes })}</span>
          </span>
          {!open && <span>{tn('programs.fields.exercise_count', count)}</span>}
        </div>
        <div className="routine-acts">
          <IconButton icon="copy" label={t('programs.fields.duplicate_routine', { name: label })} title={t('programs.fields.duplicate_routine', { name: label })} onClick={duplicate} />
          {canRemove && <IconButton icon="delete" danger label={t('programs.fields.remove_routine', { name: label })} title={t('programs.fields.remove_routine', { name: label })} onClick={remove} />}
        </div>
      </div>
      {nameError && <div className="routine-err"><FieldError id={`${nameId}-e`}>{nameError}</FieldError></div>}

      {open && (
        <div className="routine-body" id={bodyId}>
          <div className="routine-ex-head">
            <h4 className="routine-sub">{t('programs.fields.exercises_heading', { n: count })}</h4>
            <Button id={addButtonId(ri)} className="prog-add" icon="add" aria-expanded={showPicker} onClick={() => setAdding((a) => !a)}>
              {t('programs.fields.add_exercise')}
            </Button>
          </div>
          {showPicker && (
            <div className="routine-pick" onKeyDown={onPickerKey}>
              <SearchPicker<AdminExercise> id={addPickerId(ri)} name="pick:exercises" label={t('programs.fields.add_exercise_to', { name: label })}
                placeholder={t('programs.fields.add_exercise')} error={exercisesError} search={searchExercises} optionKey={(e) => e.id}
                optionLabel={exerciseLabel} onPick={(e) => { dispatch({ type: 'add_exercise', ri, ex: toExerciseLite(e) }); closePicker(); }} />
            </div>
          )}
          <RoutineExercises ri={ri} routine={routine} errors={errors} dispatch={dispatch} />
        </div>
      )}
    </section>
  );
}

export const RoutineCard = memo(RoutineCardImpl);
