/* Render an API message (copy key + raw params) as text. The API sends raw values (ids, ISO dates) so a real
   backend never formats for the UI; this is the one place they become display text:
   - `count` picks the _one form (tn);
   - `slot` (a featured slot id) becomes its label (featured.slot_*);
   - `start` / `end` (YYYY-MM-DD) become "10 Dec 2026". */
import { t, tn, hasCopy, type CopyParams } from '@/shared/copy';
import { fmtDate } from '@/shared/lib/format';
import type { Msg } from './errors';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}/;

export function msgText(m: Msg): string {
  const p: CopyParams = { ...(m.params ?? {}) };
  if (typeof p.slot === 'string' && hasCopy(`featured.slot_${p.slot}`)) p.slot = t(`featured.slot_${p.slot}` as never);
  for (const k of ['start', 'end', 'date']) if (typeof p[k] === 'string' && ISO_DATE.test(p[k] as string)) p[k] = fmtDate(p[k] as string);
  return m.count != null ? tn(m.key, m.count, p) : t(m.key, p);
}

/** Field errors -> field path: text. */
export function fieldTexts(fields: Record<string, Msg> | undefined): Record<string, string> {
  return Object.fromEntries(Object.entries(fields ?? {}).map(([k, m]) => [k, msgText(m)]));
}
