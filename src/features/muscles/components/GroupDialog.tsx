'use client';
/* New muscle group (prototype 4b): name (required, unique) and order in lists (defaults to last + 1). With `group`
   it renames that group instead (name only). The API re-checks the name (required, unique, 60 characters). */
import { useMemo, useState } from 'react';
import { t } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { useInvalidToast } from '@/shared/hooks/useInvalidToast';
import { useLiveErrors, type Errors } from '@/shared/hooks/useLiveErrors';
import { getApi } from '@/shared/lib/api';
import { fieldTexts } from '@/shared/lib/api/msg';
import type { AdminMuscleGroup } from '@/shared/lib/api/types';
import { useToast } from '@/shared/store/toast';
import type { MuscleGroup } from '@/shared/types/admin';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField } from '@/shared/ui/Field';

const NAME_ID = 'dlg-gname';
const nameId = () => NAME_ID;
/** Server limits (API.md §19): a new group's name is also its group word (40); a rename may be longer (60). */
const NEW_MAX = 40;
const RENAME_MAX = 60;

interface Props {
  open: boolean;
  groups: MuscleGroup[];
  /** Rename this group (else create a new one). */
  group?: MuscleGroup | null;
  onClose: () => void;
  onSaved: (g: AdminMuscleGroup) => void;
}

/** The same rules as the API, checked before sending. */
export function groupNameError(name: string, groups: MuscleGroup[], selfId: string | null): string {
  const n = name.trim();
  const max = selfId ? RENAME_MAX : NEW_MAX;
  if (!n) return t('muscles.group_validation_name_required');
  if (n.length > max) return t('errors.too_long', { max });
  if (groups.some((g) => g.id !== selfId && g.display_name.toLowerCase() === n.toLowerCase())) return t('muscles.group_validation_name_taken', { name: n });
  return '';
}

export function GroupDialog({ open, groups, group, onClose, onSaved }: Props) {
  const next = String(Math.max(0, ...groups.map((g) => g.order)) + 1);
  const [name, setName] = useState('');
  const [order, setOrder] = useState(next);
  /** What the server said about the name (gone when it is edited). */
  const [serverErr, setServerErr] = useState('');
  const nameErr = groupNameError(name, groups, group?.id ?? null);
  const live = useLiveErrors(useMemo((): Errors => (nameErr ? { name: nameErr } : {}), [nameErr]), nameId);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) { setWasOpen(open); if (open) { setName(group?.display_name ?? ''); setOrder(next); setServerErr(''); live.reset(); } }
  const act = useAction(group ? 'grp-rename' : 'grp-save');
  const invalid = useInvalidToast();
  const toast = useToast();
  const label = group ? t('muscles.rename_save') : t('muscles.group_create');

  const save = async () => {
    const n = name.trim();
    live.attempt();
    if (nameErr) { invalid({ name: nameErr }, NAME_ID); return; }
    const ord = Math.max(1, Math.min(999, Math.round(Number(order)) || Number(next)));
    const r = await act.run((signal) => (group ? getApi().muscles.renameGroup(group.id, n, { signal }) : getApi().muscles.createGroup(n, ord, { signal })),
      { kind: 'action', label });
    if (r.ok) { onSaved(r.data); toast.show(t(group ? 'muscles.toast_group_renamed' : 'muscles.toast_group_created'), 'success'); return; }
    if (r.error.kind === 'validation') { const f = fieldTexts(r.error.fields); setServerErr(f.name ?? ''); invalid(f, NAME_ID); }
  };

  return (
    <Dialog open={open} title={group ? t('muscles.rename_title', { name: group.display_name }) : t('muscles.add_group')} onClose={onClose}
      status={act.statusSlot} description={t('common.required_legend')}
      actions={<>
        <Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button>
        <Button variant="primary" icon={group ? 'save' : 'add'} onClick={save} {...act.buttonProps}>{label}</Button>
      </>}>
      <TextField id={NAME_ID} label={t('muscles.group_name')} placeholder={t('muscles.placeholders.group_name')} required value={name} error={live.errors.name || serverErr} maxLength={group ? RENAME_MAX : NEW_MAX}
        onBlur={live.onBlur} onChange={(e) => { setName(e.target.value); setServerErr(''); }} />
      {!group && <TextField id="dlg-gorder" label={t('muscles.group_order')} placeholder={t('muscles.placeholders.group_order')} type="number" min={1} max={999} value={order} onChange={(e) => setOrder(e.target.value)} />}
    </Dialog>
  );
}
