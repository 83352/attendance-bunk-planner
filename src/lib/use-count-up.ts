'use client';

import { useEffect, useRef, useState } from 'react';
import { useArrivedLater } from './use-arrived-later';

/**
 * Eases a number to `value` for the result card. The number the page loads with is shown as is
 * (it never counts up from 0 on the first paint); a number that appears or changes later counts
 * from where it was, over about two thirds of a second, fast at first, then settling (expo out).
 * `delayMs` holds the first count until its card has come in. Under `prefers-reduced-motion`
 * it jumps straight to the final value.
 */
export function useCountUp(value: number, { durationMs = 650, delayMs = 0, countIn = true }: {
  durationMs?: number;
  delayMs?: number;
  /** False: a number that appears later still starts at its value (a result read from saved answers, taking its skeleton's place). */
  countIn?: boolean;
} = {}): number {
  // Mounted while hydrating: the server already printed `value`, so start there.
  // Mounted later (an answer unlocked the result): start from 0 and count up.
  const arrived = useArrivedLater();
  const [shown, setShown] = useState(() => (arrived && countIn ? 0 : value));
  const shownRef = useRef(shown);
  // Only the count up from 0 waits for its card; a later change answers the tap that made it
  // straight away. Set by the first frame, not the effect, so a remount in development keeps the wait.
  const started = useRef(false);

  useEffect(() => {
    const from = shownRef.current;
    if (from === value) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now() + (arrived && !started.current ? delayMs : 0);
    let frame = 0;
    const tick = (now: number) => {
      started.current = true;
      const t = reduced ? 1 : Math.min(1, Math.max(0, now - start) / durationMs);
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      const next = from + (value - from) * eased;
      shownRef.current = next;
      setShown(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, durationMs, delayMs, arrived]);

  return shown;
}
