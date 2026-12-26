'use client';
/* "Schedule featured item" / "Edit {name}" (prototype 10a): Where, Item (a picker that searches the slot's source on
   the server; drafts labelled and refused), Start and End date (DateField: the date in words, e.g. "10 Dec 2026"; End can't be before Start).
   All four are required. Problems show under each field with one error toast; the API re-checks, and its field
   errors and "those dates are taken" (409 `overlap` with the clashing entry) land in the same places. */
import { useMemo, useState } from 'react';
import { t, tk } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { useInvalidToast } from '@/shared/hooks/useInvalidToast';
import { useLiveErrors } from '@/shared/hooks/useLiveErrors';
import { getApi } from '@/shared/lib/api';
import { fieldTexts, msgText } from '@/shared/lib/api/msg';
import type { FeaturedRow } from '@/shared/lib/api/types';
import { draftLabel } from '@/shared/lib/format';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { DateField } from '@/shared/ui/DateField';
import { SearchPicker } from '@/shared/ui/SearchPicker';
import type { FeaturedSlotId } from '@/shared/types/data';
import { SelectMenuField } from '@/shared/ui/SelectMenu';
import { SEARCH, clashMessage, validateSchedule, type PickedItem, type ScheduleInput, type SlotDef } from '../lib/featured';

const ID: Record<string, string> = { slot: 'dlg-slot', item: 'dlg-item', start: 'dlg-start', end: 'dlg-end' };
const ORDER = ['slot', 'item', 'start', 'end'];
const idOf = (path: string) => ID[path] ?? path;

interface Props {
  /** The entry being edited, or null for a new one. */
  editing: FeaturedRow | null;
  slots: SlotDef[];
  onClose: () => void;
  onSaved: () => void;
}

// an entry being edited was published when featured; the server re-checks
const fromEntry = (f: FeaturedRow): ScheduleInput => ({ slot: f.slot, item: { id: f.item_id, name: f.item_name, draft: false }, start: f.start, end: f.end });
const EMPTY: ScheduleInput = { slot: '', item: null, start: '', end: '' };
const itemLabel = (it: PickedItem) => draftLabel(it.name, it.draft);

export function ScheduleDialog({ editing, slots, onClose, onSaved }: Props) {
  const [d, setD] = useState<ScheduleInput>(() => (editing ? fromEntry(editing) : EMPTY));
  /** What a Save attempt reported (the server's field errors, a date clash): gone when that field is edited. */
  const [reported, setReported] = useState<Record<string, string>>({});
  const live = useLiveErrors(useMemo(() => fieldTexts(validateSchedule(d, slots)), [d, slots]), idOf);
  const errors = useMemo(() => ({ ...reported, ...live.errors }), [reported, live.errors]);
  const act = useAction('feat-save');
  const invalidToast = useInvalidToast();
  const source = slots.find((s) => s.id === d.slot)?.source;
  const slotOptions = useMemo(() => slots.map((s) => ({ value: s.id, label: tk(`featured.slot_${s.id}`) })), [slots]);
  const title = editing ? t('featured.edit_item', { name: editing.item_name }) : t('featured.add');

  const change = (field: 'slot' | 'item' | 'start' | 'end', patch: Partial<ScheduleInput>) => {
    setD((x) => ({ ...x, ...patch }));
    setReported((e) => {
      if (!e[field]) return e;
      const n = { ...e };
      delete n[field];
      return n;
    });
  };

  /** Shows a Save attempt's errors: every field checks live from now on; the server's stay until edited. */
  const fail = (er: Record<string, string>, fromServer: boolean) => {
    live.attempt();
    if (fromServer) setReported(er);
    const first = ORDER.find((k) => er[k]);
    invalidToast(er, first ? ID[first] : undefined);
  };

  const save = async () => {
    const er = fieldTexts(validateSchedule(d, slots));
    if (Object.keys(er).length || !d.item) { fail(er, false); return; }
    const input = { slot: d.slot as FeaturedSlotId, item_id: d.item.id, start: d.start, end: d.end };
    const r = await act.run((signal) => (editing ? getApi().featured.update(editing.id, input, { signal }) : getApi().featured.create(input, { signal })),
      { kind: 'save', label: editing ? t('common.save') : t('featured.schedule_confirm') });
    if (r.ok) { onSaved(); return; }
    const clash = clashMessage(r.error);
    if (clash) fail({ start: msgText(clash) }, true);
    else if (r.error.kind === 'validation' && r.error.fields) fail(fieldTexts(r.error.fields), true);
  };

  return (
    <Dialog open title={title} onClose={onClose} status={act.statusSlot} description={t('common.required_legend')}
      actions={<>
        <Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button>
        <Button variant="primary" icon={editing ? 'save' : 'schedule'} onClick={save} {...act.buttonProps}>{editing ? t('common.save') : t('featured.schedule_confirm')}</Button>
      </>}>
      <div className="stack" onBlur={live.onBlur}>
        <SelectMenuField id={ID.slot} label={t('featured.fields.slot')} required options={slotOptions} value={d.slot} error={errors.slot}
          onChange={(v) => change('slot', { slot: v as FeaturedSlotId | '', item: null })} />
        <SearchPicker<PickedItem> id={ID.item} name={`pick:featured:${source}`} label={t('featured.fields.item')} required disabled={!source}
          value={d.item ? itemLabel(d.item) : ''} error={errors.item}
          // disabled until a slot is chosen, so the fallback source is never searched
          search={SEARCH[source ?? 'programs']} optionKey={(it) => it.id} optionLabel={itemLabel}
          onPick={(item) => change('item', { item })} />
        <div className="cols">
          <DateField id={ID.start} label={t('featured.fields.start')} required value={d.start} error={errors.start} onChange={(start) => change('start', { start })} />
          <DateField id={ID.end} label={t('featured.fields.end')} required min={d.start || undefined} value={d.end} error={errors.end} onChange={(end) => change('end', { end })} />
        </div>
      </div>
    </Dialog>
  );
}
