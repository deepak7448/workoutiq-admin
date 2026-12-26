'use client';
/* Edit a muscle (user mockup 2026-12-26): the last change in the header, the form's cards on the left
   (MuscleFields) and the Muscle overview with its 3D preview on the right (under the form on narrow screens). Roles
   without edit get the same layout with values instead of inputs. */
import { useCallback, useMemo, type FormEvent } from 'react';
import { t } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { useFormState } from '@/shared/hooks/useFormState';
import { useInvalidToast } from '@/shared/hooks/useInvalidToast';
import { getApi, type AdminApi } from '@/shared/lib/api';
import { fieldTexts } from '@/shared/lib/api/msg';
import { useQuery } from '@/shared/lib/api/query';
import { validateMuscle, type MuscleInput } from '@/shared/lib/domain/content';
import { fmtDate, fmtTime } from '@/shared/lib/format';
import { isSafeId } from '@/shared/lib/ids';
import { PageHeader } from '@/shared/layout/PageHeader';
import type { Crumb } from '@/shared/layout/Breadcrumbs';
import { useGuardedNavigate, useUnsavedChanges } from '@/shared/store/navGuard';
import { useToast } from '@/shared/store/toast';
import type { Muscle } from '@/shared/types/admin';
import { Button, IconButton } from '@/shared/ui/Button';
import { SaveBar } from '@/shared/ui/SaveBar';
import { NotFoundState, ErrorSummary, LoadState, NoteBox } from '@/shared/ui/States';
import { useCan } from '@/features/auth/components/Can';
import { FormIntro } from '@/shared/ui/FormIntro';
import { BODY_NAMES, meshesOf } from '@/shared/anatomy/body';
import { groupOptions } from '../lib/group';
import { MuscleFields, fid } from './MuscleFields';
import { MuscleOverviewCard } from './MuscleOverviewCard';

const ORDER: (keyof MuscleInput)[] = ['display_name', 'common_name', 'group', 'location', 'primary_function', 'secondary_function', 'related'];
const crumbs = (title: string): Crumb[] => [{ label: t('muscles.title'), href: '/muscles' }, { label: title }];

const load = (id: string) => async (api: AdminApi, signal: AbortSignal) => {
  const o = { signal };
  const [muscle, groups, summary] = await Promise.all([api.muscles.get(id, o), api.muscles.groups(o), api.muscles.summary(o)]);
  return { muscle, groups, exercises: summary[id]?.exercises ?? 0, meshes: meshesOf(id) };
};
type Data = Awaited<ReturnType<ReturnType<typeof load>>>;

const toInput = (m: Muscle): MuscleInput => ({
  display_name: m.display_name, common_name: m.common_name ?? '', group: m.group, location: m.location,
  primary_function: m.primary_function, secondary_function: m.secondary_function ?? '', related: [...m.related],
});

export function MuscleEditor({ id }: { id: string }) {
  const valid = isSafeId(id);
  const fetcher = useMemo(() => load(id), [id]);
  const q = useQuery(valid ? `muscle:${id}` : null, fetcher);
  if (valid && q.status === 'ok' && q.data) return <Body id={id} data={q.data} />;
  return (
    <div className="screen">
      <PageHeader title={t('muscles.title')} crumbs={crumbs(t('muscles.title'))} />
      {valid ? <LoadState q={q} area="muscles" shape="form" back="/muscles">{() => null}</LoadState> : <NotFoundState area="muscles" back="/muscles" />}
    </div>
  );
}

function Body({ id, data }: { id: string; data: Data }) {
  const m = data.muscle;
  const readOnly = !useCan('muscles', 'edit');
  const source = useMemo(() => toInput(m), [m]);
  const key = useMemo(() => JSON.stringify(source), [source]);
  const validate = useCallback((d: MuscleInput) => fieldTexts(validateMuscle(d, id, BODY_NAMES)), [id]);
  const form = useFormState(source, key, validate);
  const act = useAction('mu-save');
  const invalid = useInvalidToast();
  const toast = useToast();
  const go = useGuardedNavigate();
  useUnsavedChanges(form.dirty && !readOnly);

  const groups = useMemo(() => groupOptions(data.groups), [data.groups]);

  const { setErrors } = form;
  const show = useCallback((er: Record<string, string>) => {
    setErrors(er);
    const first = ORDER.find((k) => er[k]);
    invalid(er, first ? fid(first) : undefined);
  }, [setErrors, invalid]);

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const er = validate(form.data);
    if (Object.keys(er).length) { show(er); return; }
    const r = await act.run((signal) => getApi().muscles.update(id, form.data, { signal }), { kind: 'save' });
    if (!r.ok) { if (r.error.kind === 'validation') show(fieldTexts(r.error.fields)); return; }
    const saved = toInput(r.data);
    form.commit(saved, JSON.stringify(saved));
    toast.show(t('muscles.toast_saved'), 'success');
  };

  const title = readOnly ? m.display_name : t('muscles.edit_title', { name: m.display_name });
  // the summary lists what a Save attempt found (and keeps up as fields are fixed)
  const errs = !form.submitted ? [] : ORDER.filter((k) => form.errors[k]).map((k) => ({ field: k, target: fid(k), text: form.errors[k] }));
  // an older server sends no updated_at: then no line at all, never an empty date
  const updated = !Number.isNaN(Date.parse(m.updated_at ?? ''))
    && <time className="ph-meta" dateTime={m.updated_at}>{t('common.last_updated', { date: fmtDate(m.updated_at), time: fmtTime(m.updated_at) })}</time>;

  return (
    <div className="screen mu-edit">
      <PageHeader title={title} crumbs={crumbs(title)} lead={t('muscles.edit_lead')} actions={updated}
        back={<IconButton className="ph-back" icon="arrow_back" label={t('muscles.back_to_list')} onClick={() => go('/muscles')} />} />
      <FormIntro>
        {readOnly && <NoteBox icon="visibility">{t('common.read_only_note')}</NoteBox>}
        {!readOnly && <NoteBox icon="info">{t('muscles.no_delete_note')}</NoteBox>}
        {/* the * on each label is explained here (WCAG 3.3.2), kept small under the note */}
        {!readOnly && <p className="cap">{t('common.required_legend')}</p>}
        <ErrorSummary errors={errs} />
      </FormIntro>
      <form noValidate onSubmit={submit} onBlur={form.onBlur} data-form="muscle">
        <div className="ex-layout">
          <div className="ex-main">
            <MuscleFields id={id} data={form.data} set={form.set} errors={form.errors} readOnly={readOnly} groups={groups} meshes={data.meshes} />
          </div>
          <aside className="ex-side">
            <MuscleOverviewCard id={id} group={{ id: m.group, name: groups.find((g) => g.value === m.group)?.label ?? m.group }}
              meshes={data.meshes} exercises={data.exercises} related={form.data.related} />
          </aside>
        </div>
        {!readOnly && (
          <SaveBar status={act.statusSlot} dirty={form.dirty}>
            <Button variant="quiet" onClick={() => go('/muscles')}>{t('common.cancel')}</Button>
            <Button type="submit" variant="primary" icon="save" {...act.buttonProps}>{t('common.save_changes')}</Button>
          </SaveBar>
        )}
      </form>
    </div>
  );
}
