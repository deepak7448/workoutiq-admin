/* Featured content rules for the schedule dialog (pure). Before a request the dialog checks what it can: slot and
   item required, drafts can't be featured, real dates, end not before start. Whether the dates are free in the slot
   is the server's answer (409 with the clashing entry): only it sees every entry. */
import type { AdminApi } from '@/shared/lib/api';
import type { ApiError, Msg } from '@/shared/lib/api/errors';
import type { FeaturedRow, ListQuery, Page } from '@/shared/lib/api/types';
import type { FieldErrors } from '@/shared/lib/domain/content';
import type { FeaturedSlotId, Id } from '@/shared/types/data';

export type SourceId = 'programs' | 'exercises' | 'foods';
export interface SlotDef { id: FeaturedSlotId; source: SourceId }
/** An item the picker offers. */
export interface PickedItem { id: Id; name: string; draft: boolean }
export interface ScheduleInput { slot: FeaturedSlotId | ''; item: PickedItem | null; start: string; end: string }

const mapPage = <T, U>(page: Page<T>, fn: (row: T) => U): Page<U> => ({ ...page, items: page.items.map(fn) });

/** The item picker's server search, per source. */
export const SEARCH: Record<SourceId, (api: AdminApi, o: ListQuery) => Promise<Page<PickedItem>>> = {
  programs: async (api, o) => mapPage(await api.programs.list(o), (p) => ({ id: p.id, name: p.name, draft: p.status === 'draft' })),
  exercises: async (api, o) => mapPage(await api.exercises.list(o), (e) => ({ id: e.id, name: e.name, draft: e.status === 'draft' })),
  foods: async (api, o) => mapPage(await api.foods.list(o), (f) => ({ id: f.id, name: f.display_name, draft: false })),
};

const ISO_DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
/** A real calendar date in YYYY-MM-DD (date inputs give '' or this; anything else is treated as missing). */
export function isIsoDay(s: string): boolean {
  if (!ISO_DAY.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function validateSchedule(d: ScheduleInput, slots: SlotDef[]): FieldErrors {
  const er: FieldErrors = {};
  if (!slots.some((s) => s.id === d.slot)) er.slot = { key: 'featured.validation.slot_required' };
  if (!d.item) er.item = { key: 'featured.validation.item_required' };
  else if (d.item.draft) er.item = { key: 'featured.validation.item_draft', params: { name: d.item.name } };
  if (!isIsoDay(d.start)) er.start = { key: 'featured.validation.start_required' };
  if (!isIsoDay(d.end)) er.end = { key: 'featured.validation.end_required' };
  else if (!er.start && d.end < d.start) er.end = { key: 'featured.validation.end_before_start' };
  return er;
}

/** The server's "those dates are taken" (409 `overlap`, the clashing entry in details.featured): its slot, name and
    dates, said under Start date. null for any other error. */
export function clashMessage(e: ApiError): Msg | null {
  const clash = e.kind === 'conflict' && e.details?.reason === 'overlap' ? (e.details.featured as FeaturedRow | undefined) : undefined;
  if (!clash) return null;
  return { key: 'featured.validation.overlap', params: { slot: clash.slot, name: clash.item_name, start: clash.start, end: clash.end } };
}
