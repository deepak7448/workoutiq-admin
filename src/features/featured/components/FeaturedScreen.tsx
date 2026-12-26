'use client';
/* /featured (prototype 10, 10a): what each slot features and when (Live now / Scheduled / Ended), Schedule featured
   item (dialog), Edit, and Remove (confirmed; the success toast has Undo, as in the prototype). Undo puts the same
   entry back if its dates are still free; leaving the screen drops the Undo and keeps the message. The server sends
   the entries 25 a page (by slot, newest start first; filter by slot) with each item's name. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Can, NoCreateNote, useCan } from '@/features/auth/components/Can';
import { t, tk } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { usePages } from '@/shared/hooks/usePages';
import { PageHeader } from '@/shared/layout/PageHeader';
import { getApi } from '@/shared/lib/api';
import { msgText } from '@/shared/lib/api/msg';
import { useQuery } from '@/shared/lib/api/query';
import type { FeaturedRow } from '@/shared/lib/api/types';
import { featuredState, type FeaturedState } from '@/shared/lib/domain/content';
import { fmtDate } from '@/shared/lib/format';
import { focusPageTitle } from '@/shared/lib/focus';
import { useToast } from '@/shared/store/toast';
import { Button, IconButton } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { NoValue } from '@/shared/ui/NoValue';
import { Pager } from '@/shared/ui/Pager';
import { SelectMenuField } from '@/shared/ui/SelectMenu';
import { EmptyState, LoadState } from '@/shared/ui/States';
import { TablePanel } from '@/shared/ui/TablePanel';
import { Tag } from '@/shared/ui/Tag';
import type { FeaturedItem, FeaturedSlotId } from '@/shared/types/data';
import type { SlotDef } from '../lib/featured';
import { ScheduleDialog } from './ScheduleDialog';

interface ScreenData { today: string; slots: SlotDef[] }

const REMOVED_TOAST = 'feat-removed';

function StateTag({ state }: { state: FeaturedState }) {
  if (state === 'live') return <Tag icon="radio_button_checked" tone="ok">{t('featured.state_live')}</Tag>;
  if (state === 'scheduled') return <Tag icon="schedule">{t('featured.state_scheduled')}</Tag>;
  return <Tag icon="history">{t('featured.state_ended')}</Tag>;
}

export function FeaturedScreen() {
  const q = useQuery<ScreenData>('featured:lookups', async (api, signal) => {
    const lookups = await api.lookups({ signal });
    return { today: lookups.today, slots: lookups.featuredSlots };
  });
  const [dialog, setDialog] = useState<{ editing: FeaturedRow | null } | null>(null);
  const canCreate = useCan('featured', 'create');
  const open = useCallback((editing: FeaturedRow | null) => setDialog({ editing }), []);

  return (
    <div className="screen">
      <PageHeader title={t('featured.title')} actions={
        <Can area="featured" action="create" otherwise={<NoCreateNote area="featured" />}>
          <Button variant="primary" icon="add" onClick={() => open(null)}>{t('featured.add')}</Button>
        </Can>
      } />
      <LoadState q={q} area="featured">
        {(data) => <FeaturedTable data={data} canCreate={canCreate} onAdd={() => open(null)} onEdit={open} dialog={dialog} closeDialog={() => setDialog(null)} />}
      </LoadState>
    </div>
  );
}

interface TableProps {
  data: ScreenData;
  canCreate: boolean;
  onAdd: () => void;
  onEdit: (f: FeaturedRow) => void;
  dialog: { editing: FeaturedRow | null } | null;
  closeDialog: () => void;
}

function FeaturedTable({ data, canCreate, onAdd, onEdit, dialog, closeDialog }: TableProps) {
  const toast = useToast();
  const canEdit = useCan('featured', 'edit');
  const canDelete = useCan('featured', 'delete');
  const undoAct = useAction('feat-undo');
  const [removing, setRemoving] = useState<FeaturedRow | null>(null);
  const [slot, setSlot] = useState<FeaturedSlotId | ''>('');
  const list = usePages('featured', (api, o) => api.featured.list(o), { slot }, { numbered: true });
  const slotOptions = useMemo(() => data.slots.map((s) => ({ value: s.id, label: tk(`featured.slot_${s.id}`) })), [data.slots]);

  // the Undo belongs to this screen: leaving it removes the button, the message stays
  useEffect(() => () => toast.dropAction(REMOVED_TOAST), [toast]);

  const columns = useMemo<Column<FeaturedRow>[]>(() => [
    { id: 'slot', header: t('featured.col_slot'), cell: (f) => tk(`featured.slot_${f.slot}`) },
    { id: 'item', header: t('featured.col_item'), rowHeader: true, cell: (f) => f.item_name },
    { id: 'start', header: t('featured.col_start'), cell: (f) => fmtDate(f.start) },
    { id: 'end', header: t('featured.col_end'), cell: (f) => fmtDate(f.end) },
    { id: 'state', header: t('featured.col_state'), cell: (f) => <StateTag state={featuredState(f, data.today)} /> },
    {
      id: 'actions', header: t('common.col_actions'), cell: (f) => {
        if (!canEdit && !canDelete) return <NoValue />;
        // the label doubles as the tooltip (title) for mouse users
        const editLabel = t('featured.edit_item', { name: f.item_name });
        const removeLabel = t('featured.remove_item', { name: f.item_name, slot: tk(`featured.slot_${f.slot}`) });
        return (
          <div className="row-icons">
            {canEdit && <IconButton icon="edit" label={editLabel} title={editLabel} onClick={() => onEdit(f)} />}
            {canDelete && <IconButton icon="close" danger label={removeLabel} title={removeLabel} onClick={() => setRemoving(f)} />}
          </div>
        );
      },
    },
  ], [canEdit, canDelete, onEdit, data.today]);

  const undo = useCallback(async (item: FeaturedItem, name: string) => {
    const r = await undoAct.run((signal) => getApi().featured.restore(item, { signal }), { kind: 'action', label: t('toast.undo') });
    if (r.ok) toast.show(t('toast.featured_restored', { name }), 'success', { key: REMOVED_TOAST });
    else if (r.error.kind === 'conflict' && r.error.msg) toast.show(msgText(r.error.msg), 'warning', { key: REMOVED_TOAST });
  }, [undoAct, toast]);

  const removed = (row: FeaturedRow) => {
    setRemoving(null);
    const item: FeaturedItem = { id: row.id, slot: row.slot, item_id: row.item_id, start: row.start, end: row.end };
    toast.show(t('featured.toast_removed'), 'success', {
      key: REMOVED_TOAST,
      action: canCreate ? { label: t('toast.undo'), fn: () => { void undo(item, row.item_name); } } : undefined,
    });
    focusPageTitle();
  };

  return (
    <>
      <TablePanel toolbar={<>
        <SelectMenuField filter id="feat-slot" label={t('featured.fields.slot')} placeholder={t('common.all')} value={slot} options={slotOptions}
          onChange={(v) => setSlot(v as FeaturedSlotId | '')} />
        {slot && <Button variant="ghost" onClick={() => setSlot('')}>{t('common.clear_filters')}</Button>}
      </>}>
        <LoadState q={list.query} area="featured">{(page) => (
          <>
            <DataTable rows={page.items} columns={columns} rowKey={(f) => f.id} label={t('featured.title')} server={{ onSort: list.sortBy, busy: list.busy }}
              empty={<EmptyState text={t('featured.empty_title')} action={canCreate ? <Button onClick={onAdd}>{t('featured.empty_action')}</Button> : undefined} />} />
            <Pager pager={list.pager} />
          </>
        )}</LoadState>
      </TablePanel>
      {undoAct.statusSlot}

      {dialog && (
        <ScheduleDialog editing={dialog.editing} slots={data.slots} onClose={closeDialog}
          onSaved={() => { closeDialog(); toast.show(t('featured.toast_saved'), 'success', { key: 'feat-saved' }); }} />
      )}
      {removing && (
        <ConfirmDialog open id="feat-remove" danger icon="close" kind="action"
          title={t('featured.remove_title', { name: removing.item_name, slot: tk(`featured.slot_${removing.slot}`) })}
          body={t('featured.remove_body')} confirmLabel={t('featured.remove_confirm')} onCancel={() => setRemoving(null)}
          run={(signal) => getApi().featured.remove(removing.id, { signal })} onDone={() => removed(removing)} />
      )}
    </>
  );
}
