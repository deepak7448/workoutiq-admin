'use client';
/* Edit a muscle (prototype 4a): names, group, location, functions, related muscles. Mesh IDs are read only here
   (set in Anatomy from the 3D model's manifest). Roles without edit get the read-only view. */
import { useCallback, useMemo, type FormEvent } from 'react';
import { t } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { useFormState } from '@/shared/hooks/useFormState';
import { useInvalidToast } from '@/shared/hooks/useInvalidToast';
import { getApi, type AdminApi } from '@/shared/lib/api';
import { fieldTexts } from '@/shared/lib/api/msg';
import { useQuery } from '@/shared/lib/api/query';
import { validateMuscle, type MuscleInput } from '@/shared/lib/domain/content';
import { isSafeId } from '@/shared/lib/ids';
import { PageHeader } from '@/shared/layout/PageHeader';
import type { Crumb } from '@/shared/layout/Breadcrumbs';
import { AppLink, useGuardedNavigate, useUnsavedChanges } from '@/shared/store/navGuard';
import { useToast } from '@/shared/store/toast';
import type { Muscle } from '@/shared/types/admin';
import { Button } from '@/shared/ui/Button';
import { CheckboxGroup } from '@/shared/ui/Choice';
import { ReadOnlyField, SelectField, TextAreaField, TextField } from '@/shared/ui/Field';
import { SaveBar } from '@/shared/ui/SaveBar';
import { NotFoundState, ErrorSummary, LoadState, NoteBox } from '@/shared/ui/States';
import { useCan } from '@/features/auth/components/Can';
import { FormIntro } from '@/shared/ui/FormIntro';
import { meshesOf } from '@/shared/anatomy/body';
import { groupOptions } from '../lib/group';

const ORDER: (keyof MuscleInput)[] = ['display_name', 'common_name', 'group', 'location', 'primary_function', 'secondary_function', 'related'];
const fid = (k: string) => `f-${k}`;
const crumbs = (title: string): Crumb[] => [{ label: t('muscles.title'), href: '/muscles' }, { label: title }];

const load = (id: string) => async (api: AdminApi, signal: AbortSignal) => {
  const o = { signal };
  const [muscle, muscles, groups] = await Promise.all([api.muscles.get(id, o), api.muscles.all(o), api.muscles.groups(o)]);
  return { muscle, muscles, groups, meshes: meshesOf(id) };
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
  const form = useFormState(source, key);
  const act = useAction('mu-save');
  const invalid = useInvalidToast();
  const toast = useToast();
  const go = useGuardedNavigate();
  useUnsavedChanges(form.dirty && !readOnly);

  const ids = useMemo(() => new Set(data.muscles.map((x) => x.id)), [data.muscles]);
  const names = useMemo(() => new Map(data.muscles.map((x) => [x.id, x.display_name])), [data.muscles]);
  const groups = useMemo(() => groupOptions(data.groups), [data.groups]);
  const relatedOpts = useMemo(() => data.muscles.filter((x) => x.id !== id).map((x) => ({ value: x.id, label: x.display_name })), [data.muscles, id]);

  const { setErrors } = form;
  const show = useCallback((er: Record<string, string>) => {
    setErrors(er);
    const first = ORDER.find((k) => er[k]);
    invalid(er, first ? fid(first) : undefined);
  }, [setErrors, invalid]);

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const er = fieldTexts(validateMuscle(form.data, id, ids));
    if (Object.keys(er).length) { show(er); return; }
    const r = await act.run((signal) => getApi().muscles.update(id, form.data, { signal }), { kind: 'save' });
    if (!r.ok) { if (r.error.kind === 'validation') show(fieldTexts(r.error.fields)); return; }
    const saved = toInput(r.data);
    form.commit(saved, JSON.stringify(saved));
    toast.show(t('muscles.toast_saved'), 'success');
  };

  const d = form.data;
  const title = readOnly ? m.display_name : t('muscles.edit_title', { name: m.display_name });
  const meshes = (
    <div className="fld">
      <span className="lbl" id="mesh-l">{t('muscles.fields.mesh_id')}</span>
      <ul className="chips" aria-labelledby="mesh-l">
        {data.meshes.length ? data.meshes.map((n) => <li key={n} className="pchip ro mono">{n}</li>) : <li className="muted">{t('common.mesh_none')}</li>}
      </ul>
      <p className="help">{t('muscles.fields.mesh_id_helper')} <AppLink className="lnk" href={`/anatomy?muscle=${encodeURIComponent(id)}`}>{t('muscles.fields.mesh_id_link')}</AppLink></p>
    </div>
  );
  const errs = ORDER.filter((k) => form.errors[k]).map((k) => ({ field: k, target: fid(k), text: form.errors[k] }));

  return (
    <div className="screen">
      <PageHeader title={title} crumbs={crumbs(title)} />
      <FormIntro>
        {readOnly ? <NoteBox icon="visibility">{t('common.read_only_note')}</NoteBox> : <p className="cap">{t('common.required_legend')}</p>}
        {!readOnly && <NoteBox icon="info">{t('muscles.no_delete_note')}</NoteBox>}
        <ErrorSummary errors={errs} />
      </FormIntro>
      {readOnly ? (
        <div className="form-grid">
          <ReadOnlyField label={t('muscles.fields.display_name')}>{d.display_name}</ReadOnlyField>
          <ReadOnlyField label={t('muscles.fields.common_name')}>{d.common_name}</ReadOnlyField>
          <ReadOnlyField label={t('muscles.fields.group')}>{groups.find((g) => g.value === d.group)?.label ?? d.group}</ReadOnlyField>
          {meshes}
          <ReadOnlyField label={t('muscles.fields.location')} full>{d.location}</ReadOnlyField>
          <ReadOnlyField label={t('muscles.fields.primary_function')} full>{d.primary_function}</ReadOnlyField>
          <ReadOnlyField label={t('muscles.fields.secondary_function')} full>{d.secondary_function}</ReadOnlyField>
          <ReadOnlyField label={t('muscles.fields.related')} full>{d.related.map((r) => names.get(r) ?? r).join(', ')}</ReadOnlyField>
        </div>
      ) : (
        <form noValidate onSubmit={submit} data-form="muscle">
          <div className="form-grid">
            <TextField id={fid('display_name')} label={t('muscles.fields.display_name')} required maxLength={80} value={d.display_name} error={form.errors.display_name} onChange={(e) => form.set('display_name', e.target.value)} />
            <TextField id={fid('common_name')} label={t('muscles.fields.common_name')} maxLength={80} value={d.common_name} onChange={(e) => form.set('common_name', e.target.value)} />
            <SelectField id={fid('group')} label={t('muscles.fields.group')} required options={groups} value={d.group} error={form.errors.group} onChange={(e) => form.set('group', e.target.value)} />
            {meshes}
            <TextAreaField id={fid('location')} label={t('muscles.fields.location')} required value={d.location} error={form.errors.location} onChange={(e) => form.set('location', e.target.value)} />
            <TextAreaField id={fid('primary_function')} label={t('muscles.fields.primary_function')} required value={d.primary_function} error={form.errors.primary_function} onChange={(e) => form.set('primary_function', e.target.value)} />
            <TextAreaField id={fid('secondary_function')} label={t('muscles.fields.secondary_function')} value={d.secondary_function} onChange={(e) => form.set('secondary_function', e.target.value)} />
            <CheckboxGroup id={fid('related')} legend={t('muscles.fields.related')} options={relatedOpts} value={d.related} error={form.errors.related} scroll onChange={(v) => form.set('related', v)} />
          </div>
          <SaveBar status={act.statusSlot} dirty={form.dirty}>
            <Button variant="quiet" onClick={() => go('/muscles')}>{t('common.cancel')}</Button>
            <Button type="submit" variant="primary" icon="save" {...act.buttonProps}>{t('common.save')}</Button>
          </SaveBar>
        </form>
      )}
    </div>
  );
}
