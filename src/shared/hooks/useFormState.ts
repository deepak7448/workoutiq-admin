'use client';
/* Form state for an edit screen: the draft values, whether they differ from what was loaded (dirty), and the field
   errors shown inline. When the loaded record changes (a re-read after a save) and the form is clean, the form takes
   the new values; a dirty form keeps the user's edits.
   Errors: `validate` (the form's own Save check) runs live through useLiveErrors; the server's errors from a Save
   attempt (e.g. a name already taken) stay until their field is edited. */
import { useCallback, useMemo, useState } from 'react';
import { isUnder } from '@/shared/lib/fieldPaths';
import { useLiveErrors, type Errors } from './useLiveErrors';

interface Snap<T> { key: string; data: T; orig: string }
const noCheck = (): Errors => ({});

export function useFormState<T extends object>(source: T, sourceKey: string, validate: (data: T) => Errors = noCheck) {
  const [st, setSt] = useState<Snap<T>>(() => ({ key: sourceKey, data: source, orig: JSON.stringify(source) }));
  const [reported, setReported] = useState<Errors>({});
  const dirty = useMemo(() => JSON.stringify(st.data) !== st.orig, [st]);
  // derived reset (React's "adjust state when a prop changes" pattern): no effect, no extra paint
  if (st.key !== sourceKey && !dirty) setSt({ key: sourceKey, data: source, orig: JSON.stringify(source) });

  const checked = useMemo(() => validate(st.data), [validate, st.data]);
  const live = useLiveErrors(checked);
  const errors = useMemo(() => ({ ...reported, ...live.errors }), [reported, live.errors]);

  const set = useCallback(<K extends keyof T>(k: K, v: T[K]) => {
    setSt((s) => ({ ...s, data: { ...s.data, [k]: v } }));
    setReported((e) => {
      const name = String(k);
      const hit = Object.keys(e).filter((p) => isUnder(p, name));
      if (!hit.length) return e;
      const next = { ...e };
      for (const p of hit) delete next[p];
      return next;
    });
  }, []);

  /** A Save attempt's errors: every field checks live from now on. What the form's own check finds already shows
      live (and goes the moment it is fixed, even by another field), so only the rest is kept: the server's errors,
      which stay until their field is edited. */
  const { attempt, reset } = live;
  const setErrors = useCallback((er: Errors) => {
    attempt();
    setReported(Object.fromEntries(Object.entries(er).filter(([path, text]) => checked[path] !== text)));
  }, [attempt, checked]);

  /** After a successful save: the saved values become the clean state. */
  const commit = useCallback((data: T, key: string) => {
    setSt({ key, data, orig: JSON.stringify(data) });
    setReported({});
    reset();
  }, [reset]);

  return { data: st.data, set, dirty, errors, setErrors, commit, onBlur: live.onBlur, submitted: live.attempted };
}
