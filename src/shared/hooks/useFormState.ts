'use client';
/* Form state for an edit screen: the draft values, whether they differ from what was loaded (dirty), and the field
   errors shown inline. When the loaded record changes (a re-read after a save) and the form is clean, the form takes
   the new values; a dirty form keeps the user's edits. Editing a field clears that field's error. */
import { useCallback, useMemo, useState } from 'react';
import { isUnder } from '@/shared/lib/fieldPaths';

interface Snap<T> { key: string; data: T; orig: string }

export function useFormState<T extends object>(source: T, sourceKey: string) {
  const [st, setSt] = useState<Snap<T>>(() => ({ key: sourceKey, data: source, orig: JSON.stringify(source) }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const dirty = useMemo(() => JSON.stringify(st.data) !== st.orig, [st]);
  // derived reset (React's "adjust state when a prop changes" pattern): no effect, no extra paint
  if (st.key !== sourceKey && !dirty) setSt({ key: sourceKey, data: source, orig: JSON.stringify(source) });

  const set = useCallback(<K extends keyof T>(k: K, v: T[K]) => {
    setSt((s) => ({ ...s, data: { ...s.data, [k]: v } }));
    setErrors((e) => {
      const name = String(k);
      const hit = Object.keys(e).filter((p) => isUnder(p, name));
      if (!hit.length) return e;
      const next = { ...e };
      for (const p of hit) delete next[p];
      return next;
    });
  }, []);
  /** After a successful save: the saved values become the clean state. */
  const commit = useCallback((saved: T, key: string) => { setSt({ key, data: saved, orig: JSON.stringify(saved) }); setErrors({}); }, []);

  return { data: st.data, set, dirty, errors, setErrors, commit };
}
