'use client';

import { useMemo, useSyncExternalStore } from 'react';

const MINUTE = 60_000;
const toMinute = (ms: number) => Math.floor(ms / MINUTE) * MINUTE;

function subscribe(onChange: () => void): () => void {
  // Checked often, but the value only changes once a minute, so nothing re-renders in between.
  const timer = setInterval(onChange, 15_000);
  // Timers are throttled in a background tab: catch up as soon as it's looked at again.
  document.addEventListener('visibilitychange', onChange);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onChange);
  };
}

const currentMinute = () => toMinute(Date.now());

/**
 * The current time, to the minute, kept up to date while the page stays open,
 * so a class that ends or a day that turns over is picked up without a reload.
 * On the server and while hydrating it is `serverNow` (when the server rendered),
 * so both sides draw the same thing; the live time takes over straight after.
 */
export function useNow(serverNow: number): Date {
  const ms = useSyncExternalStore(subscribe, currentMinute, () => toMinute(serverNow));
  return useMemo(() => new Date(ms), [ms]);
}
