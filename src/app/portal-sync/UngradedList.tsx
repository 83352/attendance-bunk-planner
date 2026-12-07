'use client';

import { useState } from 'react';
import { formatWeekdayDay } from '@/lib/format-date';
import { CheckIcon, CrossIcon } from '../icons';
import type { PortalTimetableSession } from '@/lib/portal/campx-client';
import { answerKey, type Answer, type SavedAnswers } from '@/lib/portal/saved-answers';

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * The required "did you attend?" questions for periods the portal hasn't
 * graded yet. The result stays locked until every one is answered; once they
 * are, the card collapses to a one-line summary (answers can still be changed).
 */
export function UngradedList({ sessions, periodCount, answers, onAnswer, onAttendedAll }: { sessions: PortalTimetableSession[]; /** Periods across all sessions: a double period counts as 2. */ periodCount: number; answers: SavedAnswers; onAnswer: (session: PortalTimetableSession, answer: Answer) => void; /** Marks every unanswered one as attended. */ onAttendedAll: () => void }) {
  const answered = sessions.filter((session) => answers[answerKey(session)]).length;
  const complete = answered === sessions.length;
  const [editing, setEditing] = useState(false);
  const what = periodCount === sessions.length ? plural(sessions.length, 'period') : `${plural(periodCount, 'period')} in ${plural(sessions.length, 'class')}`;

  if (complete && !editing) {
    return (
      <section key="summary" className="card animate-rise flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="m-0 flex items-center gap-2 text-[15px] leading-[1.4]">
          <CheckIcon className="text-success" />
          <span>Answered <strong>{what}</strong> the portal hasn&rsquo;t marked</span>
        </p>
        <button type="button" onClick={() => setEditing(true)} className="chip" aria-expanded={false}>Change answers</button>
      </section>
    );
  }

  return (
    <section key="questions" className="card animate-rise p-4 phone:p-5">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="heading m-0 text-[18px]">Did you attend {sessions.length === 1 ? 'this' : 'these'}?</h2>
        <span className={`font-term text-[13px] font-bold transition-colors ${complete ? 'text-success' : 'text-muted'}`}>{answered} of {sessions.length} answered</span>
      </div>
      <p className="m-0 mb-3 text-[15px] leading-[1.5] text-muted">
        The portal hasn&rsquo;t marked {what} yet. Answer to unlock your result. Answers stay on this device.
      </p>
      {!complete && sessions.length > 1 && (
        <button type="button" onClick={onAttendedAll} className="chip mb-3">
          I attended {answered === 0 ? 'all of these' : 'the rest'}
        </button>
      )}
      <div className="grid gap-2">
        {sessions.map((session) => (
          <UngradedRow key={answerKey(session)} session={session} value={answers[answerKey(session)] ?? null} onChange={(answer) => onAnswer(session, answer)} />
        ))}
      </div>
      {complete && (
        <button type="button" onClick={() => setEditing(false)} className="chip animate-rise mt-3" aria-expanded>Done</button>
      )}
    </section>
  );
}

function UngradedRow({ session, value, onChange }: { session: PortalTimetableSession; value: Answer | null; onChange: (answer: Answer) => void }) {
  const periods = session.periods.length;
  return (
    <div className="grid gap-2 rounded-[var(--ui-radius-sm)] border border-edge p-3 phone:grid-cols-[1fr_auto] phone:items-center">
      <div className="min-w-0">
        <p className="m-0 text-[15px] font-bold leading-[1.3]">{session.subjectName}</p>
        <p className="m-0 font-term text-[13px] text-muted">
          {formatWeekdayDay(session.date)} · {session.fromTime.slice(0, 5)}
          {periods > 1 ? ` · ${periods} periods` : ''}
          {session.synthetic ? ' · not on the portal yet' : ''}
        </p>
      </div>
      <div role="group" aria-label={`Did you attend ${session.subjectName} on ${formatWeekdayDay(session.date)}?`} className="grid grid-cols-2 gap-1.5 phone:flex">
        <button
          type="button"
          aria-pressed={value === 'attended'}
          onClick={() => onChange('attended')}
          className={`chip inline-flex items-center justify-center gap-1.5 ${value === 'attended' ? '!border-present !bg-present-bg !text-present' : ''}`}
        >
          {value === 'attended' && <CheckIcon size={12} />}Attended
        </button>
        <button
          type="button"
          aria-pressed={value === 'bunked'}
          onClick={() => onChange('bunked')}
          className={`chip inline-flex items-center justify-center gap-1.5 ${value === 'bunked' ? '!border-amber !bg-bunked-bg !text-bunked-ink' : ''}`}
        >
          {value === 'bunked' && <CrossIcon size={12} />}Bunked
        </button>
      </div>
    </div>
  );
}
