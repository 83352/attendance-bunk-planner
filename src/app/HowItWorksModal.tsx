'use client';

import { useRef } from 'react';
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
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[var(--ui-radius-sm)] border border-header-ink/40 bg-transparent px-3 font-term text-[13px] font-bold text-header-ink transition-[border-color,background-color,transform] duration-150 hover:border-header-ink hover:bg-header-ink/10 active:scale-[.97]"
      >
        <span aria-hidden="true" className="grid size-5 place-items-center rounded-full border border-current text-[12px] leading-none">?</span>
        <span className="hidden min-[400px]:inline">How it works</span>
        <span className="min-[400px]:hidden">Help</span>
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="how-it-works-title"
        // Tapping the dimmed area outside the panel closes it, like Esc or the close button.
        onClick={(event) => { if (event.target === dialog.current) dialog.current?.close(); }}
        className="m-auto max-h-[88vh] w-[min(640px,calc(100vw-24px))] overflow-y-auto rounded-[var(--ui-radius)] border-[length:var(--ui-border)] border-edge bg-paper p-0 text-black shadow-hard backdrop:bg-black/60"
      >
        <div className="sticky top-0 flex items-center justify-between gap-3 border-b border-edge bg-paper px-5 py-4">
          <h2 id="how-it-works-title" className="heading m-0 text-[22px] leading-none">How it works</h2>
          <button type="button" onClick={() => dialog.current?.close()} className="chip" aria-label="Close how it works">Close</button>
        </div>
        <div className="grid gap-4 px-5 py-5">
          {/* The first section is the short answer; the rest open one at a time. */}
          <div className="grid gap-2 text-[16px] leading-[1.6]">
            {SECTIONS[0].body.map((paragraph) => <p key={paragraph} className="m-0">{paragraph}</p>)}
          </div>
          <div className="grid border-t border-edge">
            {SECTIONS.slice(1).map((section) => (
              <details key={section.title} className="border-b border-edge">
                <summary className="heading flex min-h-11 cursor-pointer items-center py-2 text-[16px]">{section.title}</summary>
                <div className="grid gap-2 pb-3 text-[15px] leading-[1.6] text-muted">
                  {section.body.map((paragraph) => <p key={paragraph} className="m-0">{paragraph}</p>)}
                </div>
              </details>
            ))}
          </div>
          <MadeBy />
        </div>
      </dialog>
    </>
  );
}
