'use client';

import { useEffect } from 'react';
import { followSchemeElsewhere, switchScheme } from '@/lib/scheme';
import { MoonIcon, SunIcon } from './icons';

/**
 * The header's light/dark switch. It shows where it goes: a moon on the light page, a sun on the dark one.
 * Which icon and name show is decided by CSS (the `dark` variant), so the first paint is already right.
 */
export function SchemeToggle() {
  useEffect(followSchemeElsewhere, []);
  return (
    <button
      type="button"
      onClick={switchScheme}
      className="inline-flex size-11 cursor-pointer items-center justify-center text-header-ink transition-[color,scale] duration-150 ease-out hover:text-header-accent active:scale-90 focus-visible:outline-offset-[-3px]!"
    >
      {/* Wrapped, so the icons' own inline-block can't outrank the hiding. */}
      <span className="flex dark:hidden"><MoonIcon size={18} /></span>
      <span className="hidden dark:flex"><SunIcon size={18} /></span>
      <span className="sr-only dark:hidden">Switch to dark mode</span>
      <span className="sr-only hidden dark:inline">Switch to light mode</span>
    </button>
  );
}
