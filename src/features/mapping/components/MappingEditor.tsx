'use client';
/* The mapping of one exercise: Primary and Secondary cards, Save, and the 3D preview. Roles without mapping edit
   see the lists read only (no pick lists, no Save). */
import { useCallback, useMemo } from 'react';
import { t } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { useFormState } from '@/shared/hooks/useFormState';
import { useInvalidToast } from '@/shared/hooks/useInvalidToast';
import { getApi, type AdminApi } from '@/shared/lib/api';
import { fieldTexts } from '@/shared/lib/api/msg';
import { useQuery } from '@/shared/lib/api/query';
import type { MappingInput } from '@/shared/lib/domain/content';
import { useUnsavedChanges } from '@/shared/store/navGuard';
import { useToast } from '@/shared/store/toast';
import type { MappingRole } from '@/shared/types/data';
import { Button } from '@/shared/ui/Button';
import { SaveBar } from '@/shared/ui/SaveBar';
import { LoadState, NoteBox } from '@/shared/ui/States';
import { useCan } from '@/features/auth/components/Can';
import { ROLES, addError, addSelectId, muscleOptions, saveErrors } from '../lib/rules';
import { MappingPreview } from './MappingPreview';
import { RoleCard } from './RoleCard';

const load = (id: string) => async (api: AdminApi, signal: AbortSignal) => {
  const o = { signal };
  const [mapping, muscles, groups] = await Promise.all([api.mapping.get(id, o), api.muscles.all(o), api.muscles.groups(o)]);
  return { mapping, muscles, groups };
};
type Data = Awaited<ReturnType<ReturnType<typeof load>>>;

export function MappingEditor({ exerciseId }: { exerciseId: string }) {
  const fetcher = useMemo(() => load(exerciseId), [exerciseId]);
  const q = useQuery(`mapping:${exerciseId}`, fetcher);
  return <LoadState q={q} area="mapping" shape="cards" back="/mapping">{(d) => <Editor id={exerciseId} data={d} />}</LoadState>;
}

function Editor({ id, data }: { id: string; data: Data }) {
  const readOnly = !useCan('mapping', 'edit');
  const source = data.mapping;
  const key = useMemo(() => JSON.stringify(source), [source]);
  const form = useFormState<MappingInput>(source, key);
  const act = useAction('map-save');
  const invalid = useInvalidToast();
  const toast = useToast();
  useUnsavedChanges(form.dirty && !readOnly);

  const names = useMemo(() => new Map(data.muscles.map((m) => [m.id, m.display_name])), [data.muscles]);
  const nameRecord = useMemo(() => Object.fromEntries(names), [names]);
  const groups = useMemo(() => [...data.groups].sort((a, b) => a.order - b.order), [data.groups]);
  const { primary, secondary } = form.data;
  const options = useMemo(() => ({
    primary: muscleOptions(data.muscles, groups, primary),
    secondary: muscleOptions(data.muscles, groups, secondary),
  }), [data.muscles, groups, primary, secondary]);

  const { setErrors, set } = form;
  const fail = useCallback((er: Record<string, string>) => {
    setErrors(er);
    const role = er.primary ? 'primary' : 'secondary';
    invalid(er, addSelectId(role));
  }, [setErrors, invalid]);

  const add = (role: MappingRole) => (mid: string) => {
    const err = addError(form.data, role, mid, names);
    if (err) { fail({ [role]: err }); return false; }
    if (!form.data[role].includes(mid)) set(role, [...form.data[role], mid]);
    else setErrors({});
    return true;
  };
  const remove = (role: MappingRole) => (mid: string) => set(role, form.data[role].filter((x) => x !== mid));

  const save = async () => {
    const er = saveErrors(form.data, names) as Record<string, string>;
    if (Object.keys(er).length) { fail(er); return; }
    const r = await act.run((signal) => getApi().mapping.save(id, form.data, { signal }), { kind: 'save', busy: t('mapping.save_loading') });
    if (!r.ok) { if (r.error.kind === 'validation') fail(fieldTexts(r.error.fields)); return; }
    form.commit(r.data, JSON.stringify(r.data));
    toast.show(t('mapping.toast_saved'), 'success');
  };

  return (
    <>
      {readOnly && <NoteBox icon="visibility">{t('common.read_only_note')}</NoteBox>}
      <div className="cols-3">
        <div className="stack">
          {ROLES.map((role) => (
            <RoleCard key={role} role={role} ids={form.data[role]} names={names} options={options[role]} readOnly={readOnly}
              error={form.errors[role]} onAdd={add(role)} onRemove={remove(role)} />
          ))}
          {!readOnly && (
            <SaveBar status={act.statusSlot} dirty={form.dirty}>
              <Button variant="primary" icon="save" onClick={save} {...act.buttonProps}>{t('common.save')}</Button>
            </SaveBar>
          )}
        </div>
        <MappingPreview primary={primary} secondary={secondary} names={nameRecord} />
      </div>
    </>
  );
}
