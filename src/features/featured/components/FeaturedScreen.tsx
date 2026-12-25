'use client';
/* /featured (prototype 10, 10a): what each slot features and when (Live now / Scheduled / Ended), Schedule featured
   item (dialog), Edit, and Remove (confirmed; the success toast has Undo, as in the prototype). Undo puts the same
   entry back if its dates are still free; leaving the screen drops the Undo and keeps the message. Item names come
   from Maps built once per load. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Can, NoCreateNote, useCan } from '@/features/auth/components/Can';
import { t, tk } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { PageHeader } from '@/shared/layout/PageHeader';
import { getApi } from '@/shared/lib/api';
import { msgText } from '@/shared/lib/api/msg';
import { useQuery } from '@/shared/lib/api/query';
import type { FeaturedState } from '@/shared/lib/domain/content';
import { fmtDate } from '@/shared/lib/format';
import { focusPageTitle } from '@/shared/lib/focus';
import { useToast } from '@/shared/store/toast';
import { Button, IconButton } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { NoValue } from '@/shared/ui/NoValue';
import { EmptyState, LoadState } from '@/shared/ui/States';
import { TablePanel } from '@/shared/ui/TablePanel';
import { Tag } from '@/shared/ui/Tag';
import type { FeaturedItem } from '@/shared/types/data';
import { buildIndex, featuredRows, type FeaturedRow, type ItemLite, type NameIndex, type SlotDef, type SourceId } from '../lib/featured';
import { ScheduleDialog } from './ScheduleDialog';

interface ScreenData { items: FeaturedItem[]; today: string; slots: SlotDef[]; sources: Record<SourceId, ItemLite[]> }

const REMOVED_TOAST = 'feat-removed';

function StateTag({ state }: { state: FeaturedState }) {
  if (state === 'live') return <Tag icon="radio_button_checked" tone="ok">{t('featured.state_live')}</Tag>;
  if (state === 'scheduled') return <Tag icon="schedule">{t('featured.state_scheduled')}</Tag>;
  return <Tag icon="history">{t('featured.state_ended')}</Tag>;
}

export function FeaturedScreen() {
  const q = useQuery<ScreenData>('featured:screen', async (api, signal) => {
    const [items, programs, exercises, foods, lookups] = await Promise.all([
      api.featured.all({ signal }), api.programs.all({ signal }), api.exercises.all({ signal }), api.foods.all({ signal }), api.lookups({ signal }),
    ]);
    return {
      items, today: lookups.today, slots: lookups.featuredSlots,
      sources: {
        programs: programs.map((p) => ({ id: p.id, name: p.name, draft: p.status === 'draft' })),
        exercises: exercises.map((e) => ({ id: e.id, name: e.name, draft: e.status === 'draft' })),
        foods: foods.map((f) => ({ id: f.id, name: f.display_name, draft: false })),
      },
    };
  });
  const [dialog, setDialog] = useState<{ editing: FeaturedItem | null } | null>(null);
  const canCreate = useCan('featured', 'create');
  const open = useCallback((editing: FeaturedItem | null) => setDialog({ editing }), []);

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
  onEdit: (f: FeaturedItem) => void;
  dialog: { editing: FeaturedItem | null } | null;
  closeDialog: () => void;
}

function FeaturedTable({ data, canCreate, onAdd, onEdit, dialog, closeDialog }: TableProps) {
  const toast = useToast();
  const canEdit = useCan('featured', 'edit');
  const canDelete = useCan('featured', 'delete');
  const undoAct = useAction('feat-undo');
  const [removing, setRemoving] = useState<FeaturedRow | null>(null);
  const index: NameIndex = useMemo(() => buildIndex(data.sources), [data.sources]);
  const rows = useMemo(() => featuredRows(data.items, data.slots, index, data.today), [data.items, data.slots, index, data.today]);

  // the Undo belongs to this screen: leaving it removes the button, the message stays
  useEffect(() => () => toast.dropAction(REMOVED_TOAST), [toast]);

  const columns = useMemo<Column<FeaturedRow>[]>(() => [
    { id: 'slot', header: t('featured.col_slot'), cell: (f) => tk(`featured.slot_${f.slot}`) },
    { id: 'item', header: t('featured.col_item'), rowHeader: true, cell: (f) => f.name },
    { id: 'start', header: t('featured.col_start'), cell: (f) => fmtDate(f.start) },
    { id: 'end', header: t('featured.col_end'), cell: (f) => fmtDate(f.end) },
    { id: 'state', header: t('featured.col_state'), cell: (f) => <StateTag state={f.state} /> },
    {
      id: 'actions', header: t('common.col_actions'), cell: (f) => {
        if (!canEdit && !canDelete) return <NoValue />;
        // the label doubles as the tooltip (title) for mouse users
        const editLabel = t('featured.edit_item', { name: f.name });
        const removeLabel = t('featured.remove_item', { name: f.name, slot: tk(`featured.slot_${f.slot}`) });
        return (
          <div className="row-icons">
            {canEdit && <IconButton icon="edit" label={editLabel} title={editLabel} onClick={() => onEdit(f)} />}
            {canDelete && <IconButton icon="close" danger label={removeLabel} title={removeLabel} onClick={() => setRemoving(f)} />}
          </div>
        );
      },
    },
  ], [canEdit, canDelete, onEdit]);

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
      action: canCreate ? { label: t('toast.undo'), fn: () => { void undo(item, row.name); } } : undefined,
    });
    focusPageTitle();
  };

  return (
    <>
      <TablePanel>
        {rows.length
          ? <DataTable rows={rows} columns={columns} rowKey={(f) => f.id} label={t('featured.title')} />
          : <EmptyState text={t('featured.empty_title')} action={canCreate ? <Button onClick={onAdd}>{t('featured.empty_action')}</Button> : undefined} />}
      </TablePanel>
      {undoAct.statusSlot}

      {dialog && (
        <ScheduleDialog editing={dialog.editing} slots={data.slots} index={index} all={data.items} onClose={closeDialog}
          onSaved={() => { closeDialog(); toast.show(t('featured.toast_saved'), 'success', { key: 'feat-saved' }); }} />
      )}
      {removing && (
        <ConfirmDialog open id="feat-remove" danger icon="close" kind="action"
          title={t('featured.remove_title', { name: removing.name, slot: tk(`featured.slot_${removing.slot}`) })}
          body={t('featured.remove_body')} confirmLabel={t('featured.remove_confirm')} onCancel={() => setRemoving(null)}
          run={(signal) => getApi().featured.remove(removing.id, { signal })} onDone={() => removed(removing)} />
      )}
    </>
  );
}
