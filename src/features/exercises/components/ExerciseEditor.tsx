'use client';
/* New exercise (3a) and Edit exercise (3b), laid out as the user's mockup (2026-12-25): the field sections on the left;
   on the right (under them below 1100 px) the Publish card (status, what publishing needs, primary muscles, Publish /
   Move to draft / Delete), the Media card, then Save and Cancel. New exercises save as drafts (name, category,
   difficulty and type needed); editing a published exercise runs the full check. Roles without edit get the
   read-only view. */
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { t } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { useFormState } from '@/shared/hooks/useFormState';
import { useInvalidToast } from '@/shared/hooks/useInvalidToast';
import { getApi } from '@/shared/lib/api';
import { fieldTexts } from '@/shared/lib/api/msg';
import { useQuery } from '@/shared/lib/api/query';
import { blankExercise, exerciseToInput, type ExerciseInput } from '@/shared/lib/domain/content';
import { isSafeId } from '@/shared/lib/ids';
import { PageHeader } from '@/shared/layout/PageHeader';
import type { Crumb } from '@/shared/layout/Breadcrumbs';
import { AppLink, useGuardedNavigate, useUnsavedChanges } from '@/shared/store/navGuard';
import { useToast } from '@/shared/store/toast';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { NotFoundState, ErrorSummary, LoadState, NoteBox } from '@/shared/ui/States';
import { StatusTag } from '@/shared/ui/Tag';
import { Icon } from '@/shared/ui/Icon';
import { NoCreateNote, useCan } from '@/features/auth/components/Can';
import { FormIntro } from '@/shared/ui/FormIntro';
import { checkExercise, sortedErrors } from '../lib/form';
import { loadExercise, type ExerciseDetail } from '../lib/load';
import { ExerciseFields } from './ExerciseFields';
import { ExerciseMediaCard } from './ExerciseMediaCard';
import { ExerciseStatusActions, type PubErr } from './ExerciseStatusActions';

const crumbs = (title: string): Crumb[] => [{ label: t('exercises.title'), href: '/exercises' }, { label: title }];

export function ExerciseEditor({ id }: { id: string | null }) {
  const canCreate = useCan('exercises', 'create');
  const valid = id === null || isSafeId(id);
  const q = useQuery(valid && (id || canCreate) ? `exercise:${id ?? 'new'}` : null, (api, signal) => loadExercise(api, id, signal));
  const fallbackTitle = id ? t('exercises.title') : t('exercises.new_title');

  if (!id && !canCreate) {
    return <div className="screen"><PageHeader title={t('exercises.new_title')} crumbs={crumbs(t('exercises.new_title'))} /><NoCreateNote area="exercises" /></div>;
  }
  if (!valid) {
    return <div className="screen"><PageHeader title={fallbackTitle} crumbs={crumbs(fallbackTitle)} /><NotFoundState area="exercises" back="/exercises" /></div>;
  }
  if (q.status === 'ok' && q.data) return <EditorBody id={id} detail={q.data} />;
  return (
    <div className="screen">
      <PageHeader title={fallbackTitle} crumbs={crumbs(fallbackTitle)} />
      <LoadState q={q} area="exercises" shape="form" back="/exercises">{() => null}</LoadState>
    </div>
  );
}

function EditorBody({ id, detail }: { id: string | null; detail: ExerciseDetail }) {
  const e = detail.exercise;
  const isNew = !e;
  const canEdit = useCan('exercises', isNew ? 'create' : 'edit');
  const source = useMemo(() => (e ? exerciseToInput(e) : blankExercise()), [e]);
  const sourceKey = useMemo(() => JSON.stringify(source), [source]);
  const full = e?.status === 'published';
  const validate = useCallback((d: ExerciseInput) => checkExercise(d, id, full), [id, full]);
  const form = useFormState(source, sourceKey, validate);
  // a saved exercise keeps its slug; a new one's follows the name (ExerciseFields)
  const [slugEdited, setSlugEdited] = useState(!isNew);
  const [pubErr, setPubErr] = useState<PubErr | null>(null);
  const saveAct = useAction('ex-save');
  const invalidToast = useInvalidToast();
  const toast = useToast();
  const router = useRouter();
  const go = useGuardedNavigate();
  const readOnly = !canEdit;
  useUnsavedChanges(form.dirty && !readOnly);

  const { setErrors } = form;
  const showErrors = useCallback((er: Record<string, string>) => {
    setErrors(er);
    const first = sortedErrors(er)[0];
    invalidToast(er, first?.target);
  }, [setErrors, invalidToast]);


  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const er = validate(form.data);
    if (Object.keys(er).length) { showErrors(er); return; }
    const api = getApi();
    const r = await saveAct.run((signal) => (id ? api.exercises.update(id, form.data, { signal }) : api.exercises.create(form.data, { signal })),
      { kind: 'save', busy: t('exercises.save_loading') });
    if (!r.ok) { if (r.error.kind === 'validation') showErrors(fieldTexts(r.error.fields)); return; }
    const saved = exerciseToInput(r.data);
    form.commit(saved, JSON.stringify(saved));
    setPubErr(null);
    if (isNew) { router.replace(`/exercises/${r.data.id}`); toast.show(t('exercises.toast_draft_saved'), 'success'); }
    else toast.show(t('exercises.toast_saved'), 'success');
  };

  const title = isNew ? t('exercises.new_title') : readOnly ? e.name : t('exercises.edit_title', { name: e.name });
  // the summary lists what a Save attempt found (and keeps up as fields are fixed)
  const errs = form.submitted ? sortedErrors(form.errors) : [];
  const status = e?.status ?? 'draft';
  return (
    <div className="screen">
      <PageHeader title={title} crumbs={crumbs(title)} tags={<StatusTag status={status} />} />
      <FormIntro>
        {pubErr && (
          <p className="st-act" data-reason="server" role="alert" id="pub-err">
            <Icon name="error" /><span>{pubErr.text}</span>
            {pubErr.mapLink && e && <> <AppLink className="lnk" href={`/mapping/${e.id}`}>{t('nav.mapping')}</AppLink></>}
          </p>
        )}
        {isNew && <NoteBox>{t('exercises.draft_note')}</NoteBox>}
        {readOnly && <NoteBox icon="visibility">{t('common.read_only_note')}</NoteBox>}
        <ErrorSummary errors={errs} />
      </FormIntro>
      <form noValidate onSubmit={submit} onBlur={form.onBlur} data-form="exercise" className="ex-layout">
        <div className="ex-main">
          <ExerciseFields data={form.data} set={form.set} errors={form.errors} readOnly={readOnly} detail={detail}
            slugFollows={!slugEdited} onSlugEdited={setSlugEdited} />
        </div>
        <aside className="ex-side">
          <Card className="card-form" icon="visibility" tone="neutral" title={t('exercises.sections.publish')} titleId="ex-sec-publish">
            <div className="stack tight">
              <p className="ex-status"><span className="lbl">{t('exercises.status_label')}</span><StatusTag status={status} /></p>
              {!readOnly && (
                <NoteBox>
                  {status === 'published' ? t('common.required_legend')
                    : t('exercises.draft_required_note', { name: t('exercises.fields.name'), category: t('exercises.fields.category'), difficulty: t('exercises.fields.difficulty'), type: t('exercises.fields.exercise_type') })}
                  {' '}{t('exercises.publish_needs_muscle')}
                </NoteBox>
              )}
              <p className="cap">
                {t('mapping.primary_label')}: {detail.primaryNames.length ? detail.primaryNames.join(', ') : t('common.none')}
                {e && <> · <AppLink className="lnk" href={`/mapping/${e.id}`}>{t('nav.mapping')}</AppLink></>}
              </p>
              {e && (
                <div className="row-x">
                  <ExerciseStatusActions exercise={e} detail={detail} dirty={form.dirty} showErrors={showErrors} setPubErr={setPubErr}
                    checkSaved={() => checkExercise(source, e.id, true)} />
                </div>
              )}
            </div>
          </Card>
          <ExerciseMediaCard detail={detail} />
          {!readOnly && (
            <div className="ex-actions">
              {form.dirty && <span className="save-hint"><Icon name="edit" size="sm" />{t('common.unsaved_changes')}</span>}
              {saveAct.statusSlot}
              <Button type="submit" variant="primary" icon="save" {...saveAct.buttonProps}>{status === 'published' ? t('common.save') : t('common.save_draft')}</Button>
              <Button variant="quiet" onClick={() => go('/exercises')}>{t('common.cancel')}</Button>
            </div>
          )}
        </aside>
      </form>
    </div>
  );
}
