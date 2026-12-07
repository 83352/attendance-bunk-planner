'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { currentIstDate } from '@/domain/schedule/calendar';
import { calculateAttendance } from '@/domain/attendance/engine';
import type { CalendarOverrides } from '@/lib/portal/calendar-overrides';
import type { PortalSyncResult, PortalTimetableSession } from '@/lib/portal/campx-client';
import { answerKey, parseAnswers, pruneAnswers, readRawAnswers, saveAnswer, subscribeSaved, type Answer } from '@/lib/portal/saved-answers';
import {
  buildCalculationInput,
  describeActivePatches,
  findUngradedPastSessions,
  hasUnscheduledExamGap,
  pastOverridesFromAnswers,
  patchedTimetable,
} from '@/lib/portal/to-calculation-input';
import { SHOW_DATA_CHECK } from '@/lib/data-check';
import { useNow } from '@/lib/use-now';
import { InstallPrompt } from '../InstallPrompt';
import { MonthCalendar } from '../MonthCalendar';
import { RawDataDump } from './RawDataDump';
import { SubjectsCard } from './SubjectsCard';
import { ResultCard } from './ResultCard';
import { resultTier } from './result-tier';
import { UngradedList } from './UngradedList';

/** The college minimum. Every student is judged on it, so it's the only target the page works with. */
const TARGET = 75;

/** Everything that happens once we have real portal data: ask about ungraded past sessions, then compute and show the result. */
export function SyncedResult({ data, overrides, subjectsAvailable, serverNow, onLateIssue }: {
  data: PortalSyncResult;
  overrides: CalendarOverrides | null;
  /** False when the sign-in isn't kept, so the subjects list (loaded later, with the kept sign-in) can't be fetched. */
  subjectsAvailable: boolean;
  /** When the server rendered this, so hydration draws the same thing; the live clock takes over after. */
  serverNow: number;
  /** The subjects list found the sign-in expired, or the portal changed shape. */
  onLateIssue: (kind: 'no-cookie' | 'rejected' | 'maintenance') => void;
}) {
  // Kept current while the page is open: a class ending or midnight passing updates the questions and the result.
  const now = useNow(serverNow);
  const todayIso = currentIstDate(now);
  const ungraded = useMemo(() => findUngradedPastSessions(data, now, overrides), [data, now, overrides]);
  const patched = useMemo(() => patchedTimetable(data, overrides, now), [data, overrides, now]);
  const patchNotes = useMemo(() => describeActivePatches(data, overrides, now), [data, overrides, now]);

  // Answers live in localStorage (so they survive a reload) and are read
  // through useSyncExternalStore: the server snapshot is "nothing saved", so
  // this view can be server-rendered without a hydration mismatch.
  const rawAnswers = useSyncExternalStore(subscribeSaved, readRawAnswers, () => null);
  const answers = useMemo(() => pruneAnswers(parseAnswers(rawAnswers), ungraded.map(answerKey)), [rawAnswers, ungraded]);

  const answeredCount = ungraded.filter((session) => answers[answerKey(session)]).length;
  const allAnswered = answeredCount === ungraded.length;
  const periodsToAnswer = ungraded.reduce((sum, session) => sum + Math.max(1, session.periods.length), 0);

  // Shows as soon as every unmarked period is answered (immediately if there
  // are none). Answers are counted in periods, so a double period counts twice.
  const { result, tier } = useMemo(() => {
    if (!allAnswered) return { result: null, tier: null };
    const atTarget = calculateAttendance(buildCalculationInput(data, TARGET, pastOverridesFromAnswers(ungraded, answers), now, overrides));
    return { result: atTarget, tier: resultTier(atTarget) };
  }, [allAnswered, answers, ungraded, data, now, overrides]);

  // While locked: where the student stands now, from "bunked every unanswered period" to "attended them all".
  const lockedRange = useMemo(() => {
    if (allAnswered) return null;
    const fill = (answer: Answer) => {
      const filled = Object.fromEntries(ungraded.map((session) => [answerKey(session), answers[answerKey(session)] ?? answer]));
      return calculateAttendance(buildCalculationInput(data, TARGET, pastOverridesFromAnswers(ungraded, filled), now, overrides)).currentPercentage;
    };
    return { low: fill('bunked'), high: fill('attended') };
  }, [allAnswered, answers, ungraded, data, now, overrides]);

  const onAnswer = (session: PortalTimetableSession, answer: Answer) => {
    saveAnswer(answerKey(session), answer, ungraded.map(answerKey));
  };
  const onAttendedAll = () => {
    const keys = ungraded.map(answerKey);
    for (const session of ungraded) if (!answers[answerKey(session)]) saveAnswer(answerKey(session), 'attended', keys);
  };

  // The calendar shows the student's own answers as if the portal had marked those periods,
  // and flags only the days that still need one.
  const ungradedKeys = useMemo(() => new Set(ungraded.map(answerKey)), [ungraded]);
  const calendarTimetable = useMemo(
    () => patched.map((session) => {
      const answer = ungradedKeys.has(answerKey(session)) ? answers[answerKey(session)] : undefined;
      return answer ? { ...session, attended: answer === 'attended' } : session;
    }),
    [patched, ungradedKeys, answers],
  );
  const needsAnswerDates = useMemo(
    () => new Set(ungraded.filter((session) => !answers[answerKey(session)]).map((session) => session.date)),
    [ungraded, answers],
  );

  const headsUp = [
    ...patchNotes,
    ...(!overrides ? ['Holidays and exams the portal hasn’t published yet aren’t counted.'] : []),
    ...(hasUnscheduledExamGap(now, overrides) ? ['The next exam isn’t scheduled yet, so it isn’t counted.'] : []),
  ];

  return (
    <div className="grid gap-5">
      {ungraded.length > 0 && <UngradedList sessions={ungraded} periodCount={periodsToAnswer} answers={answers} onAnswer={onAnswer} onAttendedAll={onAttendedAll} />}

      {result && tier ? (
        <>
          <ResultCard result={result} tier={tier} fetchedAt={data.fetchedAt} />
          {/* Offered only once the student has their number, never over the sign-in or the questions. */}
          <InstallPrompt />
        </>
      ) : (
        <section className="card animate-rise p-5" role="status">
          <h2 className="heading m-0 text-[18px]">Your result is locked</h2>
          {lockedRange && (
            <p className="heading m-0 mt-3 text-[34px] leading-none tabular-nums phone:text-[40px]">
              {lockedRange.low.toFixed(2)}<span className="text-muted">&ndash;</span>{lockedRange.high.toFixed(2)}%
              <span className="sr-only"> is where you stand right now</span>
            </p>
          )}
          <p className="m-0 mt-3 text-[15px] leading-[1.5] text-muted">
            {lockedRange ? 'Where you stand now. ' : ''}Answer above for the exact number.
          </p>
        </section>
      )}

      <SubjectsCard semNo={data.currentSemNo} target={TARGET} available={subjectsAvailable} onLateIssue={onLateIssue} delayMs={60} />

      {result && headsUp.length > 0 && (
        <section className="card animate-rise !border-orange bg-warning-bg p-4" role="note" style={{ animationDelay: '90ms' }}>
          <h2 className="heading m-0 mb-2 text-[15px]">Heads up</h2>
          <ul className="m-0 grid list-disc gap-1 pl-5 font-term text-[13px] leading-[1.5]">
            {headsUp.map((note) => <li key={note}>{note}</li>)}
          </ul>
        </section>
      )}

      <section className="card animate-rise p-4 phone:p-5" style={{ animationDelay: '140ms' }}>
        <MonthCalendar
          timetable={calendarTimetable}
          overrides={overrides}
          todayIso={todayIso}
          needsAnswerDates={needsAnswerDates}
          answerableKeys={ungradedKeys}
          onAnswer={onAnswer}
        />
      </section>

      {SHOW_DATA_CHECK && <details className="card">
        <summary className="heading cursor-pointer p-4 text-[15px]">Data check <span className="font-term text-[12px] font-normal normal-case text-muted">· compare with the portal</span></summary>
        <div className="border-t border-edge p-4">
          <RawDataDump data={data} />
        </div>
      </details>}
    </div>
  );
}
