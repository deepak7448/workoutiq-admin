'use client';
import { useEffect, useState } from 'react';

/** The value, settled for `ms` (search fields filter after typing pauses). */
export function useDebounced<T>(value: T, ms = 200): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const h = setTimeout(() => setV(value), ms);
    return () => clearTimeout(h);
  }, [value, ms]);
  return v;
}
