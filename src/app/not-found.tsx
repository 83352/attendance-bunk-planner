import Link from 'next/link';
import { PageShell } from './PageShell';

/** A link to a page that doesn't exist: say so plainly, and the one way back. */
export default function NotFound() {
  return (
    <PageShell>
      <section className="frame mx-auto mt-[9dvh] max-w-[520px] p-5 phone:p-7">
        <h1 className="font-display text-h1-lg tracking-[.005em]">Nothing here</h1>
        <p className="mt-2.5 text-body text-muted">This page bunked. Check the link.</p>
        <Link className="btn-primary mt-5 phone:mt-6 phone:w-fit phone:px-7" href="/">Back to dontbunk</Link>
      </section>
    </PageShell>
  );
}
