'use client';
/* The program editor (new and edit, prototype 8a): details, the weekly schedule, routines with their exercises, the
   Save bar (the screen's one primary action) and, for a saved program, Publish / Move to draft / Delete in the page
   header (ProgramStatusActions, each confirmed). Validation runs on submit
   and then live, with an error summary, inline errors and one error toast. Leaving with unsaved edits asks first. */
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { t, tk } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { useInvalidToast } from '@/shared/hooks/useInvalidToast';
import type { Crumb } from '@/shared/layout/Breadcrumbs';
import { PageHeader } from '@/shared/layout/PageHeader';
import { getApi } from '@/shared/lib/api';
import { fieldTexts, msgText } from '@/shared/lib/api/msg';
import { useGuardedNavigate, useUnsavedChanges } from '@/shared/store/navGuard';
import { useToast } from '@/shared/store/toast';
import { Button } from '@/shared/ui/Button';
import { RadioGroup } from '@/shared/ui/Choice';
import { FieldError, SelectField, TextAreaField, TextField, type Option } from '@/shared/ui/Field';
import { Icon } from '@/shared/ui/Icon';
import { SaveBar } from '@/shared/ui/SaveBar';
import { ErrorSummary } from '@/shared/ui/States';
import type { AdminProgram } from '@/shared/types/admin';
import { FormIntro } from '@/shared/ui/FormIntro';
import { editorReducer, errorTarget, fid, initEditor, toInput, validateDraft, type EditorAction, type ExerciseLite, type TopField } from '../lib/draft';
import { ProgramStatusActions } from './ProgramStatusActions';
import { RoutineCard } from './RoutineCard';

const EMPTY: Record<string, string> = {};

interface Props { header: { title: string; crumbs: Crumb[]; tags: ReactNode }; program: AdminProgram | null; exById: Map<string, ExerciseLite>; exOptions: Option[]; categories: Option[]; levelOptions: Option[] }

export function ProgramForm({ header, program, exById, exOptions, categories, levelOptions }: Props) {
  const isNew = program == null;
  const router = useRouter();
  const leave = useGuardedNavigate();
  const toast = useToast();
  const invalidToast = useInvalidToast();
  const [state, rawDispatch] = useReducer(editorReducer, program, initEditor);
  const d = state.draft;
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>(EMPTY);
  const [pubErr, setPubErr] = useState('');
  const save = useAction('prog-save');
  useUnsavedChanges(state.dirty);
  /* Focus to move after the next render (a new routine's name, the Routines heading after a removal). */
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    if (!focusNext.current) return;
    document.getElementById(focusNext.current)?.focus();
    focusNext.current = null;
  });
  // any edit clears errors the server sent for the previous attempt (a no-op when there are none)
  const dispatch = useCallback((a: EditorAction) => { setServerErrors(EMPTY); rawDispatch(a); }, []);

  // live re-validation after the first submit; a server error lasts until the next edit
  const errors = useMemo(() => (submitted ? fieldTexts(validateDraft(d)) : EMPTY), [submitted, d]);
  const allErrors = useMemo(() => (serverErrors === EMPTY ? errors : { ...serverErrors, ...errors }), [errors, serverErrors]);
  /* Each routine card gets only its own errors (a stable empty object when it has none) so memo holds. */
  const routineErrors = useMemo(() => {
    const out: Record<string, string>[] = d.routines.map(() => EMPTY);
    for (const [path, text] of Object.entries(allErrors)) {
      const m = /^routines\.(\d+)\./.exec(path);
      if (!m) continue;
      const i = Number(m[1]);
      if (out[i] === EMPTY) out[i] = {};
      if (out[i]) out[i][path] = text;
    }
    return out;
  }, [allErrors, d.routines]);
  const summary = useMemo(() => Object.entries(allErrors).map(([field, text]) => ({ field, target: errorTarget(field), text })), [allErrors]);
  const routineOptions = useMemo(() => d.routines.map((r) => ({ value: r.id, label: r.name || r.id })), [d.routines]);

  const set = (field: TopField) => (e: { target: { value: string } }) => dispatch({ type: 'set', field, value: e.target.value });
  const focusRoutines = useCallback(() => { focusNext.current = fid('routines'); }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setPubErr('');
    const er = fieldTexts(validateDraft(d));
    const first = Object.keys(er)[0];
    if (first) { invalidToast(er, errorTarget(first)); return; }
    const input = toInput(d);
    const r = await save.run((signal) => (isNew ? getApi().programs.create(input, { signal }) : getApi().programs.update(program.id, input, { signal })), { kind: 'save', label: t('common.save') });
    if (r.ok) {
      toast.show(t('programs.toast_saved'), 'success', { key: 'prog-saved' });
      setSubmitted(false);
      rawDispatch({ type: 'reset', program: r.data });
      if (isNew) router.push(`/programs/${encodeURIComponent(r.data.id)}`);
    } else if (r.error.kind === 'validation' && r.error.fields) {
      const se = fieldTexts(r.error.fields);
      setServerErrors(se);
      const k = Object.keys(se)[0];
      invalidToast(se, k ? errorTarget(k) : undefined);
    } else if (r.error.msg) setPubErr(msgText(r.error.msg));
  };

  return (
    <>
      <PageHeader {...header} actions={program && <ProgramStatusActions program={program} exById={exById} dirty={state.dirty} setPubErr={setPubErr} />} />
      <FormIntro>
        {pubErr && <p className="st-act" data-reason="server" role="alert" id="pub-err"><Icon name="error" /><span>{pubErr}</span></p>}
        <p className="cap">{t('common.required_legend')}</p>
        {summary.length > 0 && <ErrorSummary errors={summary} />}
      </FormIntro>

      <form noValidate onSubmit={submit} data-form="program">
        <div className="form-grid">
          <TextField id={fid('name')} label={t('programs.fields.name')} required value={d.name} onChange={set('name')} error={allErrors.name} maxLength={80} />
          <SelectField id={fid('category_id')} label={t('programs.fields.category')} options={categories} value={d.category_id} onChange={set('category_id')} />
          <SelectField id={fid('level')} label={t('programs.fields.level')} required options={levelOptions} value={d.level} onChange={set('level')} error={allErrors.level} />
          <TextField id={fid('weeks')} label={t('programs.fields.weeks')} type="number" inputMode="numeric" min={1} max={52} value={d.weeks} onChange={set('weeks')} error={allErrors.weeks} />
          <TextField id={fid('days_per_week')} label={t('programs.fields.days_per_week')} required type="number" inputMode="numeric" min={1} max={7} value={d.days_per_week} onChange={set('days_per_week')} error={allErrors.days_per_week} />
          <RadioGroup id={fid('access')} legend={t('programs.fields.access')} required full={false} value={d.access} error={allErrors.access}
            options={[{ value: 'free', label: t('programs.access_free') }, { value: 'premium', label: t('programs.access_premium') }]}
            onChange={(v) => dispatch({ type: 'set', field: 'access', value: v })} />
          <TextAreaField id={fid('description')} label={t('programs.fields.description')} value={d.description} onChange={set('description')} maxLength={600} />

          <fieldset className="fs full" id={fid('schedule')} tabIndex={-1} aria-invalid={allErrors.schedule ? true : undefined} aria-describedby={allErrors.schedule ? `${fid('schedule')}-e` : undefined}>
            <legend className="fs-title">{t('programs.fields.schedule')}</legend>
            <div className="week-grid">
              {d.schedule.map((s, i) => (
                <SelectField key={s.day} id={fid(`schedule.${i}.routine_id`)} label={tk(`programs.fields.day_${s.day}`)} placeholder={t('programs.fields.rest_day')}
                  options={routineOptions} value={s.routine_id ?? ''} onChange={(e) => dispatch({ type: 'day', index: i, routineId: e.target.value || null })} />
              ))}
            </div>
            {allErrors.schedule && <FieldError id={`${fid('schedule')}-e`}>{allErrors.schedule}</FieldError>}
          </fieldset>

          <div className="fld full">
            <h2 className="h3" id={fid('routines')} tabIndex={-1}>{t('programs.fields.routines')}</h2>
            {allErrors.routines && <FieldError id={`${fid('routines')}-e`}>{allErrors.routines}</FieldError>}
            {d.routines.map((r, ri) => (
              <RoutineCard key={r.id} ri={ri} routine={r} canRemove={d.routines.length > 1} exById={exById} exOptions={exOptions}
                errors={routineErrors[ri] ?? EMPTY} dispatch={dispatch} onRemoved={focusRoutines} />
            ))}
            <div className="sec-sm">
              <Button icon="add" onClick={() => { dispatch({ type: 'add_routine' }); focusNext.current = fid(`routines[${d.routines.length}].name`); }}>{t('programs.fields.add_routine')}</Button>
            </div>
          </div>
        </div>
        <SaveBar status={save.statusSlot} dirty={state.dirty}>
          <Button variant="quiet" onClick={() => leave('/programs')}>{t('common.cancel')}</Button>
          <Button type="submit" variant="primary" icon="save" {...save.buttonProps}>{isNew ? t('common.save_draft') : t('common.save')}</Button>
        </SaveBar>
      </form>

    </>
  );
}

