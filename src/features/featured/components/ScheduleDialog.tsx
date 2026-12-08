'use client';
/* "Schedule featured item" / "Edit {name}" (prototype 10a): Where, Item (drafts labelled and refused), Start and End
   date (each with its date written out, e.g. "10 Dec 2026"). All four are required. Problems show under each field
   with one error toast; the API re-checks (overlap, drafts) and its field errors land in the same places. */
import { useMemo, useState } from 'react';
import { t, tk } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { useInvalidToast } from '@/shared/hooks/useInvalidToast';
import { getApi } from '@/shared/lib/api';
import { fieldTexts } from '@/shared/lib/api/msg';
import { fmtDate } from '@/shared/lib/format';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { SelectField, TextField } from '@/shared/ui/Field';
import type { FeaturedItem, FeaturedSlotId } from '@/shared/types/data';
import { itemName, validateSchedule, type NameIndex, type ScheduleInput, type SlotDef } from '../lib/featured';

const ID: Record<string, string> = { slot: 'dlg-slot', item: 'dlg-item', start: 'dlg-start', end: 'dlg-end' };

interface Props {
  /** The entry being edited, or null for a new one. */
  editing: FeaturedItem | null;
  slots: SlotDef[];
  index: NameIndex;
  all: FeaturedItem[];
  onClose: () => void;
  onSaved: () => void;
}

export function ScheduleDialog({ editing, slots, index, all, onClose, onSaved }: Props) {
  const [d, setD] = useState<ScheduleInput>(() => (editing ? { slot: editing.slot, item_id: editing.item_id, start: editing.start, end: editing.end } : { slot: '', item_id: '', start: '', end: '' }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const act = useAction('feat-save');
  const invalidToast = useInvalidToast();
  const source = slots.find((s) => s.id === d.slot)?.source;
  const itemOptions = useMemo(() => (source ? [...index[source].values()].map((it) => ({ value: it.id, label: it.draft ? `${it.name} (${t('common.draft_tag')})` : it.name })) : []), [source, index]);
  const slotOptions = useMemo(() => slots.map((s) => ({ value: s.id, label: tk(`featured.slot_${s.id}`) })), [slots]);
  const title = editing ? t('featured.edit_item', { name: itemName(editing, slots, index) }) : t('featured.add');

  const change = (k: keyof ScheduleInput, v: string) => {
    setD((x) => (k === 'slot' ? { ...x, slot: v as FeaturedSlotId | '', item_id: '' } : { ...x, [k]: v }));
    setErrors((e) => {
      if (!e[k === 'item_id' ? 'item' : k]) return e;
      const n = { ...e };
      delete n[k === 'item_id' ? 'item' : k];
      return n;
    });
  };

  const fail = (er: Record<string, string>) => {
    setErrors(er);
    const first = ['slot', 'item', 'start', 'end'].find((k) => er[k]);
    invalidToast(er, first ? ID[first] : undefined);
  };

  const save = async () => {
    const er = fieldTexts(validateSchedule(d, slots, index, all, editing?.id));
    if (Object.keys(er).length) { fail(er); return; }
    const input = { slot: d.slot as FeaturedSlotId, item_id: d.item_id, start: d.start, end: d.end };
    const r = await act.run((signal) => (editing ? getApi().featured.update(editing.id, input, { signal }) : getApi().featured.create(input, { signal })),
      { kind: 'save', label: editing ? t('common.save') : t('featured.schedule_confirm') });
    if (r.ok) onSaved();
    else if (r.error.kind === 'validation' && r.error.fields) fail(fieldTexts(r.error.fields));
  };

  return (
    <Dialog open title={title} onClose={onClose} status={act.statusSlot} description={t('common.required_legend')}
      actions={<>
        <Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button>
        <Button variant="primary" icon={editing ? 'save' : 'schedule'} onClick={save} {...act.buttonProps}>{editing ? t('common.save') : t('featured.schedule_confirm')}</Button>
      </>}>
      <div className="stack">
        <SelectField id={ID.slot} label={t('featured.fields.slot')} required options={slotOptions} value={d.slot} error={errors.slot} onChange={(e) => change('slot', e.target.value)} />
        <SelectField id={ID.item} label={t('featured.fields.item')} required options={itemOptions} value={d.item_id} error={errors.item} disabled={!d.slot} onChange={(e) => change('item_id', e.target.value)} />
        <div className="cols">
          <TextField id={ID.start} label={t('featured.fields.start')} required type="date" value={d.start} help={d.start ? fmtDate(d.start) : undefined} error={errors.start} onChange={(e) => change('start', e.target.value)} />
          <TextField id={ID.end} label={t('featured.fields.end')} required type="date" min={d.start || undefined} value={d.end} help={d.end ? fmtDate(d.end) : undefined} error={errors.end} onChange={(e) => change('end', e.target.value)} />
        </div>
      </div>
    </Dialog>
  );
}
