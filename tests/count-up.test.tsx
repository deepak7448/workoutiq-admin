/* Stat tile numbers count up (useCountUp, user 2026-12-25): the real number is there from the first render for
   assistive tech, the count lands on the exact value, a same-value re-read doesn't replay it, and reduced motion
   shows the final value at once. */
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StatTile } from '@/shared/ui/Card';

/** prefers-reduced-motion as the test needs it. */
function motion(reduce: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduce && q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }));
}
/** A hand-driven animation clock: frame(ms) runs the queued callbacks at that time. */
function clock() {
  let queue: FrameRequestCallback[] = [];
  vi.spyOn(performance, 'now').mockReturnValue(0);
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { queue.push(cb); return queue.length; });
  vi.stubGlobal('cancelAnimationFrame', () => { queue = []; });
  return (ms: number) => act(() => { const run = queue; queue = []; run.forEach((cb) => cb(ms)); });
}
const tile = (value: number) => <StatTile icon="group" value={value} label="Users" />;
const big = () => document.querySelector('.big') as HTMLElement;
const run = () => document.querySelector('.count-run');

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('StatTile count-up', () => {
  it('reduced motion: the final value at once, no counting copy', () => {
    motion(true);
    render(tile(1234));
    expect(big()).toHaveTextContent('1,234');
    expect(run()).toBeNull();
  });

  it('the accessible number is the real one from the first render; the count lands on the exact value', () => {
    motion(false);
    const frame = clock();
    const { rerender } = render(tile(1234));
    // the visible count starts at 0, hidden from assistive tech; the real number is already there
    expect(run()).toHaveAttribute('aria-hidden', 'true');
    expect(run()).toHaveTextContent(/^0$/);
    expect(screen.getByText('1,234')).toHaveClass('count-final');
    frame(350);
    const mid = Number(run()?.textContent?.replace(/,/g, ''));
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1234);
    frame(700);
    expect(run()).toBeNull();
    expect(big()).toHaveTextContent(/^1,234$/);
    // a re-read with the same value doesn't replay; a new value counts from the old one
    rerender(tile(1234));
    expect(run()).toBeNull();
    rerender(tile(1300));
    expect(run()).toHaveTextContent('1,234');
    frame(700);
    expect(big()).toHaveTextContent(/^1,300$/);
  });
});
