'use client';
/* The mapping of one exercise: Primary and Secondary sections and Save in the left card, the preview on the right.
   Roles without mapping edit see the lists read only (no pickers, no Save). Muscle names come from the 3D body's
   manifest. The exercise (its name, or "doesn't exist") and its mapping load together. */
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
import { NO_MUSCLES, ROLES, addError, addPickerId, saveErrors } from '../lib/rules';
import { MappingLayout } from './MappingLayout';
import { RoleSection } from './RoleSection';

const load = (id: string) => async (api: AdminApi, signal: AbortSignal) => {
  const [exercise, mapping] = await Promise.all([api.exercises.get(id, { signal }), api.mapping.get(id, { signal })]);
  return { name: exercise.name, mapping };
};

/** Before the mapping loads the form holds no muscles (it takes the loaded ones as soon as they arrive). */
const EMPTY: MappingInput = { primary: NO_MUSCLES, secondary: NO_MUSCLES };

// One component from loading to editing, so the preview (a 3D viewer) is created once per exercise.
export function MappingEditor({ exerciseId: id }: { exerciseId: string }) {
  const fetcher = useMemo(() => load(id), [id]);
  const q = useQuery(`mapping:${id}`, fetcher);
  const loaded = q.status === 'ok' ? q.data : undefined;
  const key = useMemo(() => (loaded ? JSON.stringify(loaded.mapping) : ''), [loaded]);
  const form = useFormState<MappingInput>(loaded?.mapping ?? EMPTY, key);
  const readOnly = !useCan('mapping', 'edit');
  const act = useAction('map-save');
  const invalid = useInvalidToast();
  const toast = useToast();
  useUnsavedChanges(form.dirty && !readOnly);

  const { setErrors, set } = form;
  const fail = useCallback((er: Record<string, string>) => {
    setErrors(er);
    const role = er.primary ? 'primary' : 'secondary';
    invalid(er, addPickerId(role));
  }, [setErrors, invalid]);

  const add = (role: MappingRole) => (mid: string) => {
    const err = addError(form.data, role, mid);
    if (err) { fail({ [role]: err }); return; }
    if (!form.data[role].includes(mid)) set(role, [...form.data[role], mid]);
    else setErrors({});
  };
  const remove = (role: MappingRole) => (mid: string) => set(role, form.data[role].filter((x) => x !== mid));

  const save = async () => {
    const er = saveErrors(form.data) as Record<string, string>;
    if (Object.keys(er).length) { fail(er); return; }
    const r = await act.run((signal) => getApi().mapping.save(id, form.data, { signal }), { kind: 'save', busy: t('mapping.save_loading') });
    if (!r.ok) { if (r.error.kind === 'validation') fail(fieldTexts(r.error.fields)); return; }
    form.commit(r.data, JSON.stringify(r.data));
    toast.show(t('mapping.toast_saved'), 'success');
  };

  // a missing exercise goes back to step 1; the picker stays usable while loading and after a failure
  return (
    <MappingLayout exerciseName={loaded?.name ?? ''} chosen={q.status !== 'error'} primary={form.data.primary} secondary={form.data.secondary}>
      {!loaded ? <LoadState q={q} area="mapping" shape="list" inline back="/mapping">{() => null}</LoadState> : (
        <>
          {readOnly && <NoteBox icon="visibility">{t('common.read_only_note')}</NoteBox>}
          {ROLES.map((role) => (
            <RoleSection key={role} role={role} ids={form.data[role]} readOnly={readOnly}
              error={form.errors[role]} onAdd={add(role)} onRemove={remove(role)} />
          ))}
          {!readOnly && (
            <SaveBar status={act.statusSlot} dirty={form.dirty}>
              <Button variant="primary" icon="save" onClick={save} {...act.buttonProps}>{t('common.save')}</Button>
            </SaveBar>
          )}
        </>
      )}
    </MappingLayout>
  );
}
