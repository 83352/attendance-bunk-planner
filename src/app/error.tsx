'use client';

import Link from 'next/link';
import { CAMPX_PORTAL_URL } from '@/lib/campx-url';
import { SiteHeader } from './SiteHeader';

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex min-h-[calc(100vh-47px)] w-full max-w-[680px] items-center px-5 py-10 phone:px-3">
        <section className="animate-rise w-full border-[3px] border-black bg-paper p-6 shadow-hard">
          <h1 className="m-0 font-display text-[32px] leading-none font-black uppercase">That didn&rsquo;t load</h1>
          <p className="mt-3 font-term text-[13px] leading-[1.5] text-muted">Something broke on dontbunk&rsquo;s side, not yours. Try again, or check your attendance on CampX.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button className="btn-calculate btn-calculate-hover" type="button" onClick={reset}>Try again</button>
            <a className="chip inline-flex min-h-11 items-center" href={CAMPX_PORTAL_URL} target="_blank" rel="noopener noreferrer">Open CampX<span className="sr-only"> (opens in a new tab)</span></a>
            <Link className="chip inline-flex min-h-11 items-center" href="/">Back to dontbunk</Link>
          </div>
        </section>
      </main>
    </>
  );
}
