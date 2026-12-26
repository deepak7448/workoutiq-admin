'use client';
/* A number that counts to its value (user 2026-12-25): from 0 when it first shows, from the old value when it
   changes, the same easing as --ease. Not at all with reduced motion, and not when a re-read brings the same value.
   It is only the visual copy: the real number stays on screen for assistive tech (StatTile). */
import { useEffect, useRef, useState } from 'react';

const MS = 700;
/** Ease-out cubic, close to the design system's --ease curve. */
const ease = (p: number) => 1 - (1 - p) ** 3;
// no window (server render) or no matchMedia: show the value as it is
const still = () => typeof window === 'undefined' || typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useCountUp(value: number): number {
  const [shown, setShown] = useState(() => (still() ? value : 0));
  const from = useRef(shown);

  useEffect(() => {
    const start = from.current;
    if (start === value || still()) { from.current = value; setShown(value); return; }
    const t0 = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      // a frame's timestamp can be a little before t0 (it is when the frame started): clamp, or the count dips below its start
      const p = Math.min(1, Math.max(0, (now - t0) / MS));
      const v = p === 1 ? value : Math.round(start + (value - start) * ease(p));
      from.current = v; // a change mid-way carries on from here
      setShown(v);
      if (p < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return shown;
}
