'use client';

import { useEffect, useRef, useState } from 'react';
import { clearSavedAnswers } from '@/lib/portal/saved-answers';
import { useArrivedLater } from '@/lib/use-arrived-later';

/** Slim status row shown above the result: which semester, that you're signed in, and the way out (confirmed, since it clears saved answers). */
export function SignedInBar({ semester, rollNumber, formAction, pending }: { semester: number; rollNumber: string | null; formAction: (formData: FormData) => void; pending: boolean }) {
  const [confirming, setConfirming] = useState(false);
  // After a sign-in it comes in first, ahead of the result (see SyncedResult); a page that loads signed in shows it as is.
  const arrived = useArrivedLater();
  const title = useRef<HTMLHeadingElement>(null);
  const logOut = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  // After a sign-in the form the student was typing in is gone, so focus starts again at the top of the new page
  // rather than falling to the page itself. A page that loads signed in leaves focus where the browser puts it.
  useEffect(() => {
    if (arrived) title.current?.focus({ preventScroll: true });
  }, [arrived]);
  // Keyboard focus follows the question: onto Cancel (the safe choice) when it opens, back to Log out when it closes.
  const opened = useRef(false);
  useEffect(() => {
    if (confirming) cancel.current?.focus();
    else if (opened.current) logOut.current?.focus();
    opened.current = confirming;
  }, [confirming]);

  return (
    <form action={formAction} className={`grid gap-3 ${arrived ? 'animate-enter' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 ref={title} tabIndex={-1} className="font-display text-h1 tracking-[.005em] lg:text-[32px]">Can I bunk?</h1>
          <p className="mt-[7px] flex items-center gap-[7px] font-mono text-meta font-medium text-muted">
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-present animate-status-ping" />
            <span className="truncate">Sem {semester}{rollNumber ? <> · <span className="sr-only">signed in as </span><strong className="font-semibold text-ink">{rollNumber}</strong></> : ' · signed in'}</span>
          </p>
        </div>
        {!confirming && (
          <button ref={logOut} type="button" onClick={() => setConfirming(true)} disabled={pending} className="btn-quiet-muted -mt-2 -mr-1 shrink-0 px-1 lg:-mt-1.5">
            Log out
          </button>
        )}
      </div>
      {confirming && (
        // Full width on phones; on wide screens it hugs its content under the Log out it came from.
        <div role="alertdialog" aria-labelledby="logout-question" className="slip animate-enter flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-3 phone:ml-auto phone:w-fit phone:pl-4">
          <p id="logout-question" className="text-[14px] leading-[1.4]">Log out? Your saved answers here are cleared.</p>
          <div className="ml-auto flex gap-2">
            <button ref={cancel} type="button" onClick={() => setConfirming(false)} onKeyDown={(event) => { if (event.key === 'Escape') setConfirming(false); }} className="btn-secondary">Cancel</button>
            <button
              type="submit"
              name="intent"
              value="logout"
              disabled={pending}
              // Clear this device's saved answers too, so nothing is left behind on a shared computer.
              onClick={() => clearSavedAnswers()}
              className="btn-ink"
            >
              {pending ? <>Logging out<i aria-hidden="true" className="inline-flex gap-1"><i className="dot-pulse" /><i className="dot-pulse" style={{ animationDelay: '.15s' }} /><i className="dot-pulse" style={{ animationDelay: '.3s' }} /></i></> : 'Log out'}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
