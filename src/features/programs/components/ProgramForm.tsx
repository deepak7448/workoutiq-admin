'use client';
/* The program editor (new and edit, user mockup 2026-12-26): the Program details and Schedule cards side by side,
   the Routines card (one accordion row per routine), and the Save bar at the end (the screen's one primary action).
   For a saved program, Publish / Move to draft / Delete sit in the page header (ProgramStatusActions, each
   confirmed). Validation runs on submit and then live, with an error summary, inline errors and one error toast.
   Leaving with unsaved edits asks first. */
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { t } from '@/shared/copy';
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
import { Card, CardHead } from '@/shared/ui/Card';
import { FieldError, TextAreaField, TextField, type Option } from '@/shared/ui/Field';
import { SelectMenuField } from '@/shared/ui/SelectMenu';
import { Icon } from '@/shared/ui/Icon';
import { SaveBar } from '@/shared/ui/SaveBar';
import { ErrorSummary } from '@/shared/ui/States';
import { useLiveErrors } from '@/shared/hooks/useLiveErrors';
import type { AdminProgram } from '@/shared/types/admin';
import { FormIntro } from '@/shared/ui/FormIntro';
import { editorReducer, errorTarget, fid, initEditor, toInput, validateDraft, type EditorAction, type TopField } from '../lib/draft';
import { ProgramStatusActions } from './ProgramStatusActions';
import { RoutineCard } from './RoutineCard';
import { ScheduleCard } from './ScheduleCard';

const EMPTY: Record<string, string> = {};

interface Props { header: { title: string; crumbs: Crumb[]; tags: ReactNode }; program: AdminProgram | null; categories: Option[]; levelOptions: Option[] }

export function ProgramForm({ header, program, categories, levelOptions }: Props) {
  const isNew = program == null;
  const router = useRouter();
  const leave = useGuardedNavigate();
  const toast = useToast();
  const invalidToast = useInvalidToast();
  const [state, rawDispatch] = useReducer(editorReducer, program, initEditor);
  const d = state.draft;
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

  // live checks (useLiveErrors) with the Save check; a server error lasts until the next edit
  const live = useLiveErrors(useMemo(() => fieldTexts(validateDraft(d)), [d]));
  const errors = live.errors;
  const allErrors = useMemo(() => (serverErrors === EMPTY ? errors : { ...serverErrors, ...errors }), [errors, serverErrors]);
  /* Each routine card gets only its own errors (a stable empty object when it has none) so memo holds. */
  const routineErrors = useMemo(() => {
    const out: Record<string, string>[] = d.routines.map(() => EMPTY);
    for (const [path, text] of Object.entries(allErrors)) {
      const m = /^routines\[(\d+)\]/.exec(path);
      if (!m) continue;
      const i = Number(m[1]);
      if (out[i] === EMPTY) out[i] = {};
      if (out[i]) out[i][path] = text;
    }
    return out;
  }, [allErrors, d.routines]);
  // the summary lists what a Save attempt found (and keeps up as fields are fixed)
  const summary = useMemo(() => (live.attempted ? Object.entries(allErrors).map(([field, text]) => ({ field, target: errorTarget(field), text })) : []), [live.attempted, allErrors]);
  const routineOptions = useMemo(() => d.routines.map((r) => ({ value: r.id, label: r.name || r.id })), [d.routines]);

  const setField = (field: TopField, value: string) => dispatch({ type: 'set', field, value });
  const set = (field: TopField) => (e: { target: { value: string } }) => setField(field, e.target.value);
  const focusAfter = useCallback((id: string) => { focusNext.current = id; }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    // render the errors now (a routine with errors opens) so the first invalid field is there to focus
    flushSync(() => live.attempt());
    setPubErr('');
    const er = fieldTexts(validateDraft(d));
    const first = Object.keys(er)[0];
    if (first) { invalidToast(er, errorTarget(first)); return; }
    const input = toInput(d);
    const r = await save.run((signal) => (isNew ? getApi().programs.create(input, { signal }) : getApi().programs.update(program.id, input, { signal })), { kind: 'save', label: t('common.save') });
    if (r.ok) {
      toast.show(t('programs.toast_saved'), 'success', { key: 'prog-saved' });
      live.reset();
      rawDispatch({ type: 'reset', program: r.data });
      if (isNew) router.push(`/programs/${encodeURIComponent(r.data.id)}`);
    } else if (r.error.kind === 'validation' && r.error.fields) {
      const se = fieldTexts(r.error.fields);
      flushSync(() => setServerErrors(se));
      const k = Object.keys(se)[0];
      invalidToast(se, k ? errorTarget(k) : undefined);
    } else if (r.error.msg) setPubErr(msgText(r.error.msg));
  };

  return (
    <>
      <PageHeader {...header} lead={isNew ? t('programs.new_lead') : t('programs.edit_lead')} actions={program && <ProgramStatusActions program={program} dirty={state.dirty} setPubErr={setPubErr} />} />
      <FormIntro>
        {pubErr && <p className="st-act" data-reason="server" role="alert" id="pub-err"><Icon name="error" /><span>{pubErr}</span></p>}
        {summary.length > 0 && <ErrorSummary errors={summary} />}
      </FormIntro>

      <form noValidate onSubmit={submit} onBlur={live.onBlur} data-form="program" className="prog-edit">
        {/* the mockup shows no legend; the * on labels is still explained to screen readers (WCAG 3.3.2) */}
        <p className="sr-only">{t('common.required_legend')}</p>
        <div className="prog-top">
          <Card className="prog-card" icon="description" title={t('programs.fields.details_title')} titleId="prog-details-t">
            <div className="form-grid prog-details">
              <TextField id={fid('name')} label={t('programs.fields.name')} placeholder={t('programs.placeholders.name')} required value={d.name} onChange={set('name')} error={allErrors.name} maxLength={80} />
              <SelectMenuField id={fid('category_id')} label={t('programs.fields.category')} options={categories} value={d.category_id} onChange={(v) => setField('category_id', v)} />
              <SelectMenuField id={fid('level')} label={t('programs.fields.level')} required options={levelOptions} value={d.level} onChange={(v) => setField('level', v)} error={allErrors.level} />
              <TextField id={fid('days_per_week')} label={t('programs.fields.days_per_week')} placeholder={t('programs.placeholders.days_per_week')} required type="number" inputMode="numeric" min={1} max={7} value={d.days_per_week} onChange={set('days_per_week')} error={allErrors.days_per_week} />
              <TextField id={fid('weeks')} label={t('programs.fields.weeks')} type="number" inputMode="numeric" min={1} max={52} placeholder={t('programs.fields.weeks_placeholder')} value={d.weeks} onChange={set('weeks')} error={allErrors.weeks} />
              <RadioGroup id={fid('access')} legend={t('programs.fields.access')} required full={false} value={d.access} error={allErrors.access}
                options={[{ value: 'free', label: t('programs.access_free') }, { value: 'premium', label: t('programs.access_premium') }]}
                onChange={(v) => setField('access', v)} />
              <TextAreaField id={fid('description')} label={t('programs.fields.description')} placeholder={t('programs.placeholders.description')} value={d.description} onChange={set('description')} maxLength={600} rows={2} />
            </div>
          </Card>
          <ScheduleCard schedule={d.schedule} routineOptions={routineOptions} error={allErrors.schedule} dispatch={dispatch} />
        </div>

        <section className="card prog-card" id={fid('routines')} tabIndex={-1} aria-labelledby="prog-routines-t">
          <CardHead icon="layers" title={t('programs.fields.routines')} titleId="prog-routines-t"
            actions={<Button className="prog-add" icon="add" onClick={() => { dispatch({ type: 'add_routine' }); focusAfter(fid(`routines[${d.routines.length}].name`)); }}>{t('programs.fields.add_routine')}</Button>} />
          {allErrors.routines && <FieldError id={`${fid('routines')}-e`}>{allErrors.routines}</FieldError>}
          <div className="routines">
            {d.routines.map((r, ri) => (
              <RoutineCard key={r.id} ri={ri} routine={r} canRemove={d.routines.length > 1}
                errors={routineErrors[ri] ?? EMPTY} dispatch={dispatch} focusAfter={focusAfter} />
            ))}
          </div>
        </section>

        <SaveBar inline status={save.statusSlot} dirty={state.dirty}>
          <Button variant="quiet" onClick={() => leave('/programs')}>{t('common.cancel')}</Button>
          <Button type="submit" variant="primary" icon="save" {...save.buttonProps}>{isNew ? t('common.save_draft') : t('common.save_changes')}</Button>
        </SaveBar>
      </form>
    </>
  );
}

