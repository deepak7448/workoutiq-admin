/* Featured content rules for the schedule dialog (pure). They mirror the API's checkFeatured, so the dialog can show
   every problem before a request: slot and item required, drafts can't be featured, real dates, end not before
   start, no overlap with another entry of the same slot (dates inclusive). The API checks again. */
import type { Msg } from '@/shared/lib/api/errors';
import { featuredClash, featuredState, type FeaturedState, type FieldErrors } from '@/shared/lib/domain/content';
import type { FeaturedItem, FeaturedSlotId, Id } from '@/shared/types/data';

export type SourceId = 'programs' | 'exercises' | 'foods';
export interface ItemLite { id: Id; name: string; draft: boolean }
export interface SlotDef { id: FeaturedSlotId; source: SourceId }
export interface ScheduleInput { slot: FeaturedSlotId | ''; item_id: Id; start: string; end: string }

/** Name lookup per slot, built once per load: Map per source (never a .find per row). */
export type NameIndex = Record<SourceId, Map<Id, ItemLite>>;
export const buildIndex = (sources: Record<SourceId, ItemLite[]>): NameIndex => ({
  programs: new Map(sources.programs.map((x) => [x.id, x])),
  exercises: new Map(sources.exercises.map((x) => [x.id, x])),
  foods: new Map(sources.foods.map((x) => [x.id, x])),
});

const ISO_DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
/** A real calendar date in YYYY-MM-DD (date inputs give '' or this; anything else is treated as missing). */
export function isIsoDay(s: string): boolean {
  if (!ISO_DAY.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function validateSchedule(d: ScheduleInput, slots: SlotDef[], index: NameIndex, all: FeaturedItem[], selfId?: Id): FieldErrors {
  const er: FieldErrors = {};
  const slot = slots.find((s) => s.id === d.slot);
  if (!slot) er.slot = { key: 'featured.validation.slot_required' };
  if (!d.item_id) er.item = { key: 'featured.validation.item_required' };
  else if (slot) {
    const it = index[slot.source].get(d.item_id);
    if (!it) er.item = { key: 'featured.validation.item_required' };
    else if (it.draft) er.item = { key: 'featured.validation.item_draft', params: { name: it.name } };
  }
  if (!isIsoDay(d.start)) er.start = { key: 'featured.validation.start_required' };
  if (!isIsoDay(d.end)) er.end = { key: 'featured.validation.end_required' };
  else if (!er.start && d.end < d.start) er.end = { key: 'featured.validation.end_before_start' };
  if (!Object.keys(er).length && slot) {
    const clash = featuredClash(all, slot.id, d.start, d.end, selfId);
    if (clash) er.start = overlapMsg(clash, slots, index);
  }
  return er;
}

function overlapMsg(clash: FeaturedItem, slots: SlotDef[], index: NameIndex): Msg {
  return { key: 'featured.validation.overlap', params: { slot: clash.slot, name: itemName(clash, slots, index), start: clash.start, end: clash.end } };
}

export function itemName(f: Pick<FeaturedItem, 'slot' | 'item_id'>, slots: SlotDef[], index: NameIndex): string {
  const src = slots.find((s) => s.id === f.slot)?.source;
  return (src && index[src].get(f.item_id)?.name) || f.item_id;
}

export interface FeaturedRow extends FeaturedItem { name: string; state: FeaturedState }
/** Rows in the prototype's order: by slot, then start date. */
export function featuredRows(items: FeaturedItem[], slots: SlotDef[], index: NameIndex, today: string): FeaturedRow[] {
  return items
    .map((f) => ({ ...f, name: itemName(f, slots, index), state: featuredState(f, today) }))
    .sort((a, b) => a.slot.localeCompare(b.slot) || a.start.localeCompare(b.start));
}
