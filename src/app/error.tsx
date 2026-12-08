'use client';

import Link from 'next/link';
import { CAMPX_PORTAL_URL } from '@/lib/campx-url';
import { PageShell } from './PageShell';

/**
 * Something on dontbunk's side failed while rendering. The same frame as the answer:
 * what happened, then one way forward (Try again), the portal itself, and the way home.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <PageShell>
      <section className="frame mx-auto mt-[9dvh] max-w-[520px] p-5 phone:p-7">
        <h1 className="font-display text-h1-lg tracking-[.005em]">That didn&rsquo;t load</h1>
        <p className="mt-2.5 text-body text-muted">Something broke on dontbunk&rsquo;s side, not yours. Try again, or check your attendance on CampX.</p>
        {/* Phones: Try again fills the first row, the other two share the second. Wide screens: one row. */}
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-[18px] phone:mt-6">
          <button className="btn-primary phone:w-fit phone:px-7" type="button" onClick={reset}>Try again</button>
          <a className="btn-secondary" href={CAMPX_PORTAL_URL} target="_blank" rel="noopener noreferrer">Open CampX<span className="sr-only"> (opens in a new tab)</span></a>
          <Link className="btn-quiet" href="/">Back to dontbunk</Link>
        </div>
      </section>
    </PageShell>
  );
}
