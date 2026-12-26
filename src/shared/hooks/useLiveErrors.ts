'use client';
/* Live field checks for every admin form (user 2026-12-25). Give it the errors the form's own Save check finds for
   the current values (`live`), so Save and the live checks can never disagree. It returns the ones to show:
   - a fresh field shows nothing while it is typed into; it is checked when it first loses focus (form onBlur);
   - after that, and for every field after a Save attempt (`attempted`), it re-checks on every change, so an error
     goes the moment it is fixed and comes back as soon as it breaks;
   - an error that appears on blur is announced politely; focus stays where the person put it. */
import { useCallback, useMemo, useState, type FocusEvent } from 'react';
import { fieldId } from '@/shared/lib/fieldPaths';
import { useAnnounce } from '@/shared/store/announce';

export type Errors = Record<string, string>;
const NONE: Errors = {};

/** Has the field with element `id` lost focus: the element itself, an item inside it ('f-safety' -> 'f-safety-1'),
    or the group it sits in ('f-routines-0-name' is inside the 'f-routines-0' card)? */
function isTouched(touched: ReadonlySet<string>, id: string): boolean {
  for (const t of touched) if (t === id || t.startsWith(`${id}-`) || id.startsWith(`${t}-`)) return true;
  return false;
}

/** The ids of the element that lost focus and of its ancestors up to where onBlur sits: a form (a checkbox's
    fieldset, a list) or the field itself (a dialog's input). */
function idsUpTo(el: HTMLElement, boundary: HTMLElement): string[] {
  const out: string[] = [];
  for (let n: HTMLElement | null = el; n; n = n === boundary ? null : n.parentElement) if (n.id) out.push(n.id);
  return out;
}

/** `idOf` maps an error's field path to its element id (the API style 'routines[0].name' -> 'f-routines-0-name'). */
export function useLiveErrors(live: Errors, idOf: (path: string) => string = fieldId) {
  const [touched, setTouched] = useState<ReadonlySet<string>>(() => new Set());
  const [attempted, setAttempted] = useState(false);
  const say = useAnnounce();

  const errors = useMemo(() => {
    if (attempted) return live;
    const shown = Object.entries(live).filter(([path]) => isTouched(touched, idOf(path)));
    return shown.length ? Object.fromEntries(shown) : NONE;
  }, [live, attempted, touched, idOf]);

  /** Put on the <form> (or on a lone field): marks the field that lost focus as checked and says its error, if it now has one. */
  const onBlur = useCallback((e: FocusEvent<HTMLElement>) => {
    // focus moving inside the same field (a select's or picker's open list) hasn't left it yet (user 2026-12-25)
    const to = e.relatedTarget as HTMLElement | null;
    if (to && (e.target as HTMLElement).closest('.fld')?.contains(to)) return;
    const ids = idsUpTo(e.target as HTMLElement, e.currentTarget);
    if (ids.every((id) => touched.has(id))) return;
    const next = new Set([...touched, ...ids]);
    setTouched(next);
    if (attempted) return; // after a Save attempt every error is already on screen
    // focus going to Save (or a dialog's main button): its own error toast says it, so don't say it twice
    if ((e.relatedTarget as HTMLElement | null)?.closest('[type="submit"], .btn-primary, .btn-danger')) return;
    const fresh = Object.entries(live).find(([path]) => !isTouched(touched, idOf(path)) && isTouched(next, idOf(path)));
    if (fresh) say(fresh[1]);
  }, [touched, attempted, live, say, idOf]);

  /** A Save attempt: from now on every field checks live. */
  const attempt = useCallback(() => setAttempted(true), []);
  /** After a successful save: back to fresh. */
  const reset = useCallback(() => { setTouched(new Set()); setAttempted(false); }, []);

  return { errors, onBlur, attempt, attempted, reset };
}
