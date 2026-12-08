'use client';

import Link from 'next/link';
import type { MouseEvent } from 'react';
import { HowItWorks } from './HowItWorksModal';
import { SchemeToggle } from './SchemeToggle';

type SiteHeaderProps = {
  /**
   * Called when the user clicks the dontbunk logo. Return `true` to
   * prevent the default Link navigation (e.g. when the caller has already
   * reset the page state in-place). The Link still navigates to "/" by
   * default so right-click / cmd-click / assistive tech still work.
   */
  onHomeClick?: (event: MouseEvent<HTMLAnchorElement>) => boolean | void;
};

export function SiteHeader({ onHomeClick }: SiteHeaderProps = {}) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (!onHomeClick) return;
    // Returning true from the callback skips the default Link navigation,
    // letting the caller reset state without leaving the current page.
    if (onHomeClick(event) === true) event.preventDefault();
  }
  return (
    // The ink bar runs edge to edge (and under a notch); what's on it lines up with the page column.
    <header className="site-header border-b border-header-rule bg-header pt-[env(safe-area-inset-top)] text-header-ink">
      <div className="page-column flex h-[52px] items-center justify-between">
        {/* The padding widens the tap target and gives the focus ring room; the negative margin keeps the
            word on the page column. The ring is drawn inside the 44px target (the global one, outset by 3px,
            would be clipped by the 52px bar), hence the one important override. */}
        <Link onClick={handleClick} className="-ml-2.5 inline-flex min-h-11 items-center px-2.5 font-display text-[25px] leading-none tracking-[.01em] text-header-ink no-underline focus-visible:outline-offset-[-3px]!" href="/" aria-label="dontbunk home">
          dont<span className="text-header-accent">bunk</span>
        </Link>
        <div className="flex items-center">
          <SchemeToggle />
          <HowItWorks />
        </div>
      </div>
    </header>
  );
}
