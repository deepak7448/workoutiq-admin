'use client';
/* Two app-level live regions (polite + assertive) for messages that have no visible region of their own
   ("3 results", "Loading users", "{mesh} added to {muscle}"). Text is cleared first so repeats are announced. */
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

type Announce = (text: string, assertive?: boolean) => void;
const Ctx = createContext<Announce>(() => undefined);
export const useAnnounce = () => useContext(Ctx);

export function AnnounceProvider({ children }: { children: ReactNode }) {
  const [polite, setPolite] = useState('');
  const [assertive, setAssertive] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const say = useCallback<Announce>((text, a = false) => {
    const set = a ? setAssertive : setPolite;
    set('');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => set(text), 60);
  }, []);
  const value = useMemo(() => say, [say]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <p className="sr-only" aria-live="polite">{polite}</p>
      <p className="sr-only" aria-live="assertive">{assertive}</p>
    </Ctx.Provider>
  );
}
