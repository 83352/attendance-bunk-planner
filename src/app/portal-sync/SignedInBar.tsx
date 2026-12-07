'use client';

import { useEffect, useRef, useState } from 'react';
import { clearSavedAnswers } from '@/lib/portal/saved-answers';

/** Slim status row shown above the result: which semester, that you're signed in, and the way out (confirmed, since it clears saved answers). */
export function SignedInBar({ semester, rollNumber, formAction, pending }: { semester: number; rollNumber: string | null; formAction: (formData: FormData) => void; pending: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const logOut = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  // Keyboard focus follows the question: onto Cancel (the safe choice) when it opens, back to Log out when it closes.
  const opened = useRef(false);
  useEffect(() => {
    if (confirming) cancel.current?.focus();
    else if (opened.current) logOut.current?.focus();
    opened.current = confirming;
  }, [confirming]);

  return (
    <form action={formAction} className="grid animate-rise gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="heading m-0 text-[22px] leading-[1.1]">Can I bunk?</h1>
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap font-term text-[13px] text-muted">
            <span aria-hidden="true" className="size-2 rounded-full bg-present animate-status-ping" />
            <span className="truncate">Sem {semester}{rollNumber ? <> · <span className="sr-only">signed in as </span><strong className="font-bold text-black">{rollNumber}</strong></> : ' · signed in'}</span>
          </span>
          {!confirming && (
            <button ref={logOut} type="button" onClick={() => setConfirming(true)} disabled={pending} className="chip whitespace-nowrap">
              Log out
            </button>
          )}
        </div>
      </div>
      {confirming && (
        <div role="alertdialog" aria-labelledby="logout-question" className="card animate-calendar-pop flex flex-wrap items-center justify-between gap-3 p-3">
          <p id="logout-question" className="m-0 text-[15px] leading-[1.4]">Log out? Your saved answers here are cleared.</p>
          <div className="flex gap-2">
            <button ref={cancel} type="button" onClick={() => setConfirming(false)} onKeyDown={(event) => { if (event.key === 'Escape') setConfirming(false); }} className="chip">Cancel</button>
            <button
              type="submit"
              name="intent"
              value="logout"
              disabled={pending}
              // Clear this device's saved answers too, so nothing is left behind on a shared computer.
              onClick={() => clearSavedAnswers()}
              className="chip !border-error !text-error"
            >
              {pending ? <>Logging out<i aria-hidden="true" className="ml-1.5 inline-flex gap-1 align-middle"><i className="dot-pulse" /><i className="dot-pulse" style={{ animationDelay: '.15s' }} /><i className="dot-pulse" style={{ animationDelay: '.3s' }} /></i></> : 'Log out'}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
