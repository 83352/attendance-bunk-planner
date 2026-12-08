'use client';

import { useRef } from 'react';
import { ChevronDownIcon, HelpIcon } from './icons';
import { MadeBy } from './MadeBy';

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: 'What dontbunk does',
    body: [
      'It reads your attendance and timetable from CampX and tells you how many periods you can bunk and still finish the semester at 75%, the college minimum. CampX is always the final word.',
    ],
  },
  {
    title: 'Signing in and your password',
    body: [
      'Your password goes over HTTPS through dontbunk’s server to CampX, only to get a sign-in token. It’s never logged or saved in a database.',
      'The token stays in a cookie on this device, and each visit fetches fresh data. CampX ends a sign-in after about a day, so with Keep me signed in ticked your roll number and password are also kept here, encrypted, to sign you back in. Untick it on a shared computer. Log out revokes the token and clears the cookies, saved password and answers from this device.',
      'Accounts with two-step verification (MFA) turned on aren’t supported yet.',
    ],
  },
  {
    title: 'Where the numbers come from',
    body: [
      'Periods held and attended are the portal’s own counts for this semester. Periods to come are read from your timetable, so a lab counts as the periods it takes.',
      'When your class splits into batches for labs, only your batch’s lab is counted (worked out from the classes already marked for you).',
    ],
  },
  {
    title: 'Periods that aren’t marked yet',
    body: [
      'If a period that already ended is still unmarked, dontbunk asks whether you attended. Your result unlocks once every one is answered. Answers stay on this device and are dropped once the portal marks the period.',
      'Today’s classes join the list as they end.',
    ],
  },
  {
    title: 'The bunk budget',
    body: [
      'The big number is how many periods you can bunk and still finish at or above 75%. The line under it is where you’d land if you used them all. A double period counts as 2.',
      'Below 75%, it shows how many periods in a row get you back, and by when. If 75% is out of reach, it shows the best you can finish at.',
    ],
  },
  {
    title: 'Safe, Careful, Tight, Danger',
    body: [
      'Safe: you can bunk and stay above 75%. Careful: you’re at the line, or recovery is easy. Tight: getting back to 75% takes most of the periods left. Danger: 75% is nearly or fully out of reach.',
    ],
  },
  {
    title: 'Full days off',
    body: [
      'A range, because days differ in length. Skipping your longest days uses the budget fastest (the low number); skipping your shortest stretches it (the high number). Tap the i beside it for your own days.',
    ],
  },
  {
    title: 'Exams, holidays and special Saturdays',
    body: [
      'Exam periods count toward your percentage but can’t be bunked, so they’re left out of periods left, full days off and bunks per week.',
      'When the portal is slow to show a holiday, special Saturday or exam dates, dontbunk adds them from its own calendar until it catches up. A Heads up note says when.',
    ],
  },
  {
    title: 'Reading the calendar',
    body: [
      'The corner mark is your attendance: a green tick, every period attended; an amber half circle, at least one bunked; a red cross, absent all day. A dashed “?” needs your answer. H, E and W mark holidays, exams and working Saturdays. Tap a day to see its classes.',
    ],
  },
  {
    title: 'If a number looks wrong',
    body: [
      'If it differs from CampX, trust CampX.',
    ],
  },
];

/** Header button that opens a detailed, scrollable explanation of how the app works. */
export function HowItWorks() {
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <>
      {/* Sits in the header: the label lines up with the page column, the padding only widens the tap target.
          Its focus ring is drawn inside the target so the 52px bar doesn't clip it (see SiteHeader). */}
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="-mr-2.5 inline-flex min-h-11 cursor-pointer items-center gap-[7px] px-2.5 text-[14px] leading-none font-semibold text-header-ink decoration-[1.5px] underline-offset-[4px] hover:underline active:underline focus-visible:outline-offset-[-3px]!"
      >
        <HelpIcon size={19} />
        <span className="hidden min-[400px]:inline">How it works</span>
        <span className="min-[400px]:hidden">Help</span>
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="how-it-works-title"
        // Tapping the dimmed area outside the panel closes it, like Esc or the close button.
        onClick={(event) => { if (event.target === dialog.current) dialog.current?.close(); }}
        // The dialog lives inside the ink header, whose focus ring is lime: on the paper panel it goes back to ink.
        className="sheet frame m-auto max-h-[min(86dvh,760px)] w-[calc(100%-32px)] max-w-[560px] overflow-y-auto overscroll-contain p-0 text-ink [--color-header-accent:var(--color-ink)]"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-rule bg-panel px-5 py-3">
          <h2 id="how-it-works-title" className="section-title text-[19px]">How it works</h2>
          <button type="button" onClick={() => dialog.current?.close()} className="btn-secondary" aria-label="Close how it works">Close</button>
        </div>
        {/* Running prose, so proportional figures: Inter's tabular set also widens the hyphen ("sign - in"). */}
        <div className="px-5 pt-4 pb-6 text-body leading-[1.55] normal-nums">
          {/* The first section is the short answer; the rest open one at a time. */}
          <div className="grid gap-3">
            {SECTIONS[0].body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          </div>
          <div className="mt-4 border-t border-rule">
            {SECTIONS.slice(1).map((section) => (
              <details key={section.title} className="group/row border-b border-rule">
                <summary className="group/title flex min-h-[52px] items-center justify-between gap-3 py-3 text-[15px] leading-[1.3] font-bold">
                  {section.title}
                  <ChevronDownIcon
                    size={16}
                    className="text-muted [transition:rotate_.32s_var(--ease-out),color_.16s_var(--ease-out)] group-open/row:rotate-180 group-hover/title:text-ink"
                  />
                </summary>
                <div className="-mt-1 grid gap-3 pb-4 text-muted">
                  {section.body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                </div>
              </details>
            ))}
          </div>
          <div className="mt-3">
            <MadeBy />
          </div>
        </div>
      </dialog>
    </>
  );
}
