'use client';

import { useLayoutEffect, useRef, useState, type Ref } from 'react';
import { formatWeekdayDay } from '@/lib/format-date';
import { useArrivedLater } from '@/lib/use-arrived-later';
import { CheckIcon, HalfIcon } from '../icons';
import { Phrases } from '../Phrases';
import type { PortalTimetableSession } from '@/lib/portal/campx-client';
import { answerKey, type Answer, type SavedAnswers } from '@/lib/portal/saved-answers';

/** "1 period", "3 periods"; pass the plural when it isn't just an added s ("classes"). */
const plural = (count: number, word: string, many = `${word}s`) => `${count} ${count === 1 ? word : many}`;

/**
 * The required "did you attend?" questions for periods the portal hasn't
 * graded yet. The result stays locked until every one is answered; once they
 * are, the card collapses to a one-line summary (answers can still be changed).
 */
export function UngradedList({ sessions, periodCount, answers, onAnswer, onAttendedAll, keptCheck = false }: {
  sessions: PortalTimetableSession[];
  /** Periods across all sessions: a double period counts as 2. */
  periodCount: number;
  answers: SavedAnswers;
  onAnswer: (session: PortalTimetableSession, answer: Answer) => void;
  /** Marks every unanswered one as attended. */
  onAttendedAll: () => void;
  /** Before saved answers are read (see SyncedResult): draws the questions and the summary both, for the page's inline check to pick one. */
  keptCheck?: boolean;
}) {
  const answered = sessions.filter((session) => answers[answerKey(session)]).length;
  const complete = answered === sessions.length;
  const [editing, setEditing] = useState(false);
  // Opening and closing swap the whole card, so focus follows: into the questions, back to "Change answers".
  const changeButton = useRef<HTMLButtonElement>(null);
  const questionsTitle = useRef<HTMLHeadingElement>(null);
  const toggled = useRef(false);
  const toggle = (open: boolean) => {
    toggled.current = true;
    setEditing(open);
  };
  useLayoutEffect(() => {
    if (!toggled.current) return;
    toggled.current = false;
    const target = (editing ? questionsTitle : changeButton).current;
    target?.focus({ preventScroll: true });
    // The new card takes the old one's place; if that's above the screen ("Done" at the bottom of a
    // long list), bring its top back before the first frame rather than letting focus centre it.
    const top = target?.closest('section')?.getBoundingClientRect().top ?? 0;
    if (top < 0) window.scrollBy({ top: top - 12, behavior: 'instant' });
  }, [editing]);
  const what = periodCount === sessions.length ? plural(sessions.length, 'period') : `${plural(periodCount, 'period')} in ${plural(sessions.length, 'class', 'classes')}`;

  const answeredView = complete && !editing;
  return (
    <>
      {(keptCheck || answeredView) && (
        <AnsweredSummary key="summary" what={what} buttonRef={changeButton} onChange={() => toggle(true)} untilRead={keptCheck ? 'kept' : undefined} />
      )}
      {(keptCheck || !answeredView) && (
        // Comes in only when reopened with "Change answers"; the open questions are there from the first paint.
        // mb-1: the hard shadow takes 5px of the gap, so the next block sits a little further off.
        <section key="questions" data-until-read={keptCheck ? 'questions' : undefined} className={`frame mb-1 flex flex-col p-4 phone:p-5 ${editing ? 'animate-enter' : ''}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 ref={questionsTitle} tabIndex={-1} className="section-title">Did you attend {sessions.length === 1 ? 'this' : 'these'}?</h2>
            <span className={`text-meta font-semibold ${complete ? 'text-present' : 'text-muted'}`}>{answered} of {sessions.length} answered</span>
          </div>
          <p className="mt-1.5 text-small text-muted">
            The portal hasn&rsquo;t marked {what} yet. Answer to unlock your result. Answers stay on this device.
          </p>
          {!complete && sessions.length > 1 && (
            <button type="button" onClick={onAttendedAll} className="btn-secondary mt-3.5 phone:self-start">
              I attended {answered === 0 ? 'all of these' : 'the rest'}
            </button>
          )}
          <div className="mt-3.5 divide-y divide-rule border-t border-rule">
            {sessions.map((session) => (
              <UngradedRow key={answerKey(session)} session={session} value={answers[answerKey(session)] ?? null} onChange={(answer) => onAnswer(session, answer)} />
            ))}
          </div>
          {complete && (
            <button type="button" onClick={() => toggle(false)} className="btn-ink mt-1 phone:self-start" aria-expanded>Done</button>
          )}
        </section>
      )}
    </>
  );
}

/**
 * Every question answered: one line, with a way back to the questions. Comes in when it takes the questions'
 * place; drawn as is when the page loads with it (answers saved on an earlier visit).
 */
function AnsweredSummary({ what, buttonRef, onChange, untilRead }: { what: string; buttonRef: Ref<HTMLButtonElement>; onChange: () => void; untilRead?: 'kept' }) {
  const arrived = useArrivedLater();
  return (
    <section data-until-read={untilRead} className={`slip flex items-start gap-2 p-3 text-small leading-[1.35] ${arrived ? 'animate-enter' : ''}`}>
      <CheckIcon size={16} className="mt-px flex-none text-present" />
      <p className="min-w-0">
        Answered <strong className="font-bold">{what}</strong> the portal hasn&rsquo;t marked.{' '}
        {/* Ends the sentence, so the summary stays one line on wide screens and two on a phone. The ::after makes the tap target 44px tall. */}
        <button ref={buttonRef} type="button" onClick={onChange} className="btn-quiet relative inline min-h-0 [font-size:inherit] leading-[inherit] whitespace-nowrap after:absolute after:-inset-x-1 after:-inset-y-[13px] after:content-['']" aria-expanded={false}>
          Change answers
        </button>
      </p>
    </section>
  );
}

function UngradedRow({ session, value, onChange }: { session: PortalTimetableSession; value: Answer | null; onChange: (answer: Answer) => void }) {
  const periods = session.periods.length;
  return (
    <div className="grid gap-2.5 py-3 phone:grid-cols-[minmax(0,1fr)_auto] phone:items-center phone:gap-4">
      <div className="min-w-0">
        <p className="text-body leading-[1.3] font-bold">{session.subjectName}</p>
        <p className="mt-0.5 text-small text-muted">
          <Phrases parts={[formatWeekdayDay(session.date), session.fromTime.slice(0, 5), periods > 1 && `${periods} periods`, session.synthetic && 'not on the portal yet']} />
        </p>
      </div>
      {/* Pressed fills with ink; its mark appears only while pressed: the check draws in, the half circle gives a small bounce. */}
      <div role="group" aria-label={`Did you attend ${session.subjectName} on ${formatWeekdayDay(session.date)}?`} className="flex gap-2">
        <button
          type="button"
          aria-pressed={value === 'attended'}
          onClick={() => onChange('attended')}
          className="btn-secondary flex-1 phone:w-[124px] phone:flex-none"
        >
          {value === 'attended' && <CheckIcon size={14} className="animate-draw" />}Attended
        </button>
        <button
          type="button"
          aria-pressed={value === 'bunked'}
          onClick={() => onChange('bunked')}
          className="btn-secondary flex-1 phone:w-[124px] phone:flex-none"
        >
          {value === 'bunked' && <HalfIcon size={14} className="animate-press-pop" />}Bunked
        </button>
      </div>
    </div>
  );
}
