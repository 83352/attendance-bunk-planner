'use client';

import { useState } from 'react';
import { clearSavedAnswers } from '@/lib/portal/saved-answers';
import { useArrivedLater } from '@/lib/use-arrived-later';
import { CalendarIcon, ChevronLeftIcon } from '../icons';

export type PlannerEntry = {
  /** The planner screen is showing: the bar titles it and offers the way back. */
  screen: boolean;
  onOpen: () => void;
  onBack: () => void;
  /** A saved plan no longer fits, shown as a dot on the Planner button. */
  alert: boolean;
};

/** Slim status row shown above the result: which semester, that you're signed in, and the way out (confirmed, since it clears saved answers). */
export function SignedInBar({ semester, rollNumber, formAction, pending, planner }: {
  semester: number;
  rollNumber: string | null;
  formAction: (formData: FormData) => void;
  pending: boolean;
  /** The way into the planner screen, and back out of it. */
  planner: PlannerEntry;
}) {
  const [confirming, setConfirming] = useState(false);
  // After a sign-in it comes in first, ahead of the result (see SyncedResult); a page that loads signed in shows it as is.
  const arrived = useArrivedLater();
  const screen = planner.screen;

  return (
    <form action={formAction} className={`grid gap-3 ${arrived ? 'animate-enter' : ''}`}>
      <div className="flex items-start justify-between gap-2 min-[360px]:gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-h1 tracking-[.005em] lg:text-[32px]">{screen ? 'Planner' : 'Can I bunk?'}</h1>
          <p className="mt-[7px] flex items-center gap-[7px] font-mono text-meta font-medium text-muted">
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-present animate-status-ping" />
            <span className="truncate">Sem {semester}{rollNumber ? <> · <span className="sr-only">signed in as </span><strong className="font-semibold text-ink">{rollNumber}</strong></> : ' · signed in'}</span>
          </p>
        </div>
        {screen ? (
          <button type="button" onClick={planner.onBack} className="btn-secondary shrink-0 gap-1.5 pr-4 pl-3">
            <ChevronLeftIcon size={14} />Back
          </button>
        ) : (
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" onClick={planner.onOpen} className="btn-secondary relative gap-2 px-3.5">
              {/* The icon goes on small phones, and the gap before the buttons narrows under 360px, so the title keeps to
                  one line beside the two buttons on a 320px phone too. */}
              <span className="hidden min-[400px]:contents"><CalendarIcon size={15} /></span>Planner
              {planner.alert && (
                <>
                  {/* Absolutely placed, so the button never changes size when it appears. */}
                  <span aria-hidden="true" className="absolute -top-1 -right-1 size-2.5 rounded-full bg-error ring-2 ring-ground" />
                  <span className="sr-only">: your plan no longer fits</span>
                </>
              )}
            </button>
            {!confirming && (
              <button type="button" onClick={() => setConfirming(true)} disabled={pending} className="btn-quiet-muted shrink-0 -mr-1 px-1">
                Log out
              </button>
            )}
          </div>
        )}
      </div>
      {confirming && !screen && (
        // Full width on phones; on wide screens it hugs its content under the Log out it came from.
        <div role="alertdialog" aria-labelledby="logout-question" className="slip animate-enter flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-3 phone:ml-auto phone:w-fit phone:pl-4">
          <p id="logout-question" className="text-[14px] leading-[1.4]">Log out? Your saved answers here are cleared.</p>
          <div className="ml-auto flex gap-2">
            <button type="button" onClick={() => setConfirming(false)} className="btn-secondary">Cancel</button>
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
