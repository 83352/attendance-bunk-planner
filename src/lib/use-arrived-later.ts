'use client';

import { useState, useSyncExternalStore } from 'react';

const noSubscribe = () => () => {};

/** False while the server renders and during hydration; true once the page is interactive. */
export function useHydrated(): boolean {
  return useSyncExternalStore(noSubscribe, () => true, () => false);
}

/**
 * True when the component mounted after the page was already up (a sign-in, an answer that
 * unlocked the result), false for what the server rendered. Entrance motion is for things that
 * arrive; the first paint is shown as is.
 */
export function useArrivedLater(): boolean {
  const hydrated = useHydrated();
  const [arrived] = useState(hydrated);
  return arrived;
}
