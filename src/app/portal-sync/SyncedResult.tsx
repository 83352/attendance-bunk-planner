'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { currentIstDate } from '@/domain/schedule/calendar';
import { calculateAttendance } from '@/domain/attendance/engine';
import type { CalendarOverrides } from '@/lib/portal/calendar-overrides';
import type { PortalSyncResult, PortalTimetableSession } from '@/lib/portal/campx-client';
import {
  answerKey,
  clearPlans,
  keptAnswersScript,
  keptPlansScript,
  parseAnswers,
  parsePlans,
  pruneAnswers,
  readRawAnswers,
  readRawPlans,
  saveAnswer,
  savePlans,
  subscribeSaved,
  type Answer,
} from '@/lib/portal/saved-answers';
import {
  buildCalculationInput,
  describeActivePatches,
  findUngradedPastSessions,
  hasUnscheduledExamGap,
  pastOverridesFromAnswers,
  patchedTimetable,
  plannableSessions,
} from '@/lib/portal/to-calculation-input';
import { formatWeekdayDay } from '@/lib/format-date';
import { SHOW_DATA_CHECK } from '@/lib/data-check';
import { useArrivedLater, useHydrated } from '@/lib/use-arrived-later';
import { useCountUp } from '@/lib/use-count-up';
import { useNow } from '@/lib/use-now';
import { InfoIcon } from '../icons';
import { InstallPrompt } from '../InstallPrompt';
import { MonthCalendar } from '../MonthCalendar';
import { ResultSkeleton } from '../ResultSkeleton';
import { RawDataDump } from './RawDataDump';
import { SubjectsCard } from './SubjectsCard';
import { fitDisplaySize, ResultCard } from './ResultCard';
import { resultTier } from './result-tier';
import { UngradedList } from './UngradedList';
import { playFold, readBlockTops } from './fold';

/** The college minimum. Every student is judged on it, so it's the only target the page works with. */
const TARGET = 75;

/** After a sign-in: the signed-in bar comes in, then this page, then the answer lifts onto its shadow. */
const ARRIVAL_PAGE_MS = 60;
const ARRIVAL_LIFT_MS = 120;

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
  const arrived = useArrivedLater();
  const hydrated = useHydrated();
  const todayIso = currentIstDate(now);
  const ungraded = useMemo(() => findUngradedPastSessions(data, now, overrides), [data, now, overrides]);
  const patched = useMemo(() => patchedTimetable(data, overrides, now), [data, overrides, now]);
  const patchNotes = useMemo(() => describeActivePatches(data, overrides, now), [data, overrides, now]);

  // Answers live in localStorage (so they survive a reload) and are read
  // through useSyncExternalStore: the server snapshot is "nothing saved", so
  // this view can be server-rendered without a hydration mismatch.
  const rawAnswers = useSyncExternalStore(subscribeSaved, readRawAnswers, () => null);
  const answers = useMemo(() => pruneAnswers(parseAnswers(rawAnswers), ungraded.map(answerKey)), [rawAnswers, ungraded]);

  // Bunks planned from the calendar, read the same way. Only classes still ahead count: a planned day
  // that has come and gone drops out by itself.
  const rawPlans = useSyncExternalStore(subscribeSaved, readRawPlans, () => null);
  const plannable = useMemo(() => plannableSessions(patched, now, overrides), [patched, now, overrides]);
  const plannableKeys = useMemo(() => new Set(plannable.map(answerKey)), [plannable]);
  const plannedKeys = useMemo(() => new Set(parsePlans(rawPlans).filter((key) => plannableKeys.has(key))), [rawPlans, plannableKeys]);
  const plannedByDate = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const session of plannable) {
      if (plannedKeys.has(answerKey(session))) byDate.set(session.date, (byDate.get(session.date) ?? 0) + session.periods.length);
    }
    return byDate;
  }, [plannable, plannedKeys]);
  // Whether a saved plan was there when the page became interactive. The first paint's result is worked out
  // without it (the server can't read it), so with one the card is drawn again, fading in with the plan counted.
  const [planRead, setPlanRead] = useState<'pending' | 'none' | 'some'>('pending');
  if (hydrated && planRead === 'pending') setPlanRead(plannedKeys.size > 0 ? 'some' : 'none');

  const answeredCount = ungraded.filter((session) => answers[answerKey(session)]).length;
  const allAnswered = answeredCount === ungraded.length;
  // Saved answers are read only once the page is interactive, so until then it's drawn both ways: an inline
  // check (keptAnswersScript) shows the answered view's stand-ins when every question already has an answer
  // from an earlier visit, so a returning student never sees the questions flash up and fold away.
  const keptCheck = !hydrated && ungraded.length > 0;
  // An answer given on this page: the result it unlocks arrives. A result read from saved answers on load
  // simply takes its skeleton's place.
  const [answeredHere, setAnsweredHere] = useState(false);
  const periodsToAnswer = ungraded.reduce((sum, session) => sum + Math.max(1, session.periods.length), 0);

  // Shows as soon as every unmarked period is answered (immediately if there
  // are none). Answers are counted in periods, so a double period counts twice.
  const { result, tier } = useMemo(() => {
    if (!allAnswered) return { result: null, tier: null };
    const atTarget = calculateAttendance(buildCalculationInput(data, TARGET, pastOverridesFromAnswers(ungraded, answers), now, overrides, plannedKeys));
    return { result: atTarget, tier: resultTier(atTarget) };
  }, [allAnswered, answers, ungraded, data, now, overrides, plannedKeys]);

  // What the plan does, in a few words, for the calendar: the result card above says it in full.
  const planEffect = (() => {
    if (!result || result.plannedBunks === 0) return null;
    const recovery = result.recoveryToTarget;
    if (result.planOverBudgetBy > 0) return `${result.planOverBudgetBy} over your budget`;
    if (!recovery.reachable) return `${TARGET}% out of reach`;
    if ((recovery.periodsRequired ?? 0) > 0) return recovery.completesOn ? `back at ${TARGET}% by ${formatWeekdayDay(recovery.completesOn)}` : null;
    return `${result.maximumBunks} more you can bunk`;
  })();
  const onPlan = (keys: string[], planned: boolean) => savePlans(keys, planned, [...plannableKeys]);
  // A saved plan can change the first paint's result: until it's read, a stand-in shows instead (keptPlansScript).
  const plansCheck = !hydrated && ungraded.length === 0 && result !== null;

  // While locked: where the student stands now, from "bunked every unanswered period" to "attended them all".
  const lockedRange = useMemo(() => {
    if (allAnswered) return null;
    const fill = (answer: Answer) => {
      const filled = Object.fromEntries(ungraded.map((session) => [answerKey(session), answers[answerKey(session)] ?? answer]));
      return calculateAttendance(buildCalculationInput(data, TARGET, pastOverridesFromAnswers(ungraded, filled), now, overrides)).currentPercentage;
    };
    return { low: fill('bunked'), high: fill('attended') };
  }, [allAnswered, answers, ungraded, data, now, overrides]);

  // Where the student's last answer came from: the questions fold away when the last one is answered
  // there, while an answer in the calendar leaves the student working in the calendar. (Saved answers
  // read after a reload come from neither, and never move focus, scroll or anything else.)
  const grid = useRef<HTMLDivElement>(null);
  const answeredFrom = useRef<'list' | 'calendar' | null>(null);
  const blockTops = useRef<Map<Element, number> | null>(null);
  const beforeAnswer = (from: 'list' | 'calendar') => {
    setAnsweredHere(true);
    answeredFrom.current = from;
    blockTops.current = null;
    if (from !== 'list' || allAnswered || !grid.current) return;
    blockTops.current = readBlockTops(grid.current);
    // The fold places things itself: keep the browser's scroll anchoring from shifting the page under it.
    const root = document.documentElement;
    root.style.overflowAnchor = 'none';
    requestAnimationFrame(() => requestAnimationFrame(() => { root.style.overflowAnchor = ''; }));
  };
  const saveFor = (session: PortalTimetableSession, answer: Answer) => saveAnswer(answerKey(session), answer, ungraded.map(answerKey));
  const onListAnswer = (session: PortalTimetableSession, answer: Answer) => {
    beforeAnswer('list');
    saveFor(session, answer);
  };
  const onCalendarAnswer = (session: PortalTimetableSession, answer: Answer) => {
    beforeAnswer('calendar');
    saveFor(session, answer);
  };
  const onAttendedAll = () => {
    beforeAnswer('list');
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
  // Shown with the result (a stand-in, with the result's, while saved answers are read).
  const showHeadsUp = headsUp.length > 0 && (result !== null || keptCheck);

  // Wide screens (lg): the calendar on the right, beside the left column's blocks: the questions,
  // the result, Subjects, Heads up and Data check. The calendar spans all of that column's rows;
  // the last row is 1fr, so a calendar taller than the column adds room under the column, never
  // between its blocks. Smaller screens keep one column, in this order.
  const leftBlocks = [ungraded.length > 0, true, true, showHeadsUp, SHOW_DATA_CHECK].filter(Boolean).length;

  // The last answer in the questions folds them away, taking the pressed button with it. Before the
  // first frame: focus goes to the result rather than falling to the page; if the fold left the result
  // above the screen (answered at the bottom of a long list), the page jumps to it, so its lift plays
  // where it's seen; and the blocks below glide up from where they were (fold.ts).
  const wasUnlocked = useRef(allAnswered);
  useLayoutEffect(() => {
    const unlockedNow = allAnswered && !wasUnlocked.current;
    wasUnlocked.current = allAnswered;
    const before = blockTops.current;
    blockTops.current = null;
    if (!unlockedNow || answeredFrom.current !== 'list' || !grid.current) return;
    const heading = document.getElementById('result-heading');
    heading?.focus({ preventScroll: true });
    const top = grid.current.getBoundingClientRect().top;
    if (top < 0) window.scrollBy({ top: top - 12, behavior: 'instant' });
    if (before) playFold(grid.current, before, heading?.closest('section') ?? null);
  }, [allAnswered]);

  // The inline checks mark the grid itself; once the page is interactive the stand-ins are gone, so the marks go too.
  useEffect(() => {
    if (!hydrated) return;
    grid.current?.removeAttribute('data-kept-answers');
    grid.current?.removeAttribute('data-kept-plans');
  }, [hydrated]);

  return (
    <div
      ref={grid}
      // The inline check below adds data-kept-answers to this element before React reads it.
      suppressHydrationWarning
      className={`grid gap-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)] lg:grid-rows-[repeat(var(--rows-before-last),auto)_1fr] lg:items-start lg:gap-x-8 ${arrived ? 'animate-enter' : ''}`}
      style={{ '--rows-before-last': leftBlocks - 1, ...(arrived && { animationDelay: `${ARRIVAL_PAGE_MS}ms` }) } as CSSProperties}
    >
      {/* Runs as the page is parsed, before the blocks after it are drawn. React never runs it: it's gone once the page is interactive. */}
      {keptCheck && <script dangerouslySetInnerHTML={{ __html: keptAnswersScript(ungraded.map(answerKey)) }} />}
      {plansCheck && <script dangerouslySetInnerHTML={{ __html: keptPlansScript(todayIso) }} />}

      {ungraded.length > 0 && <UngradedList sessions={ungraded} periodCount={periodsToAnswer} answers={answers} onAnswer={onListAnswer} onAttendedAll={onAttendedAll} keptCheck={keptCheck} />}

      {result && tier ? (
        <>
          <ResultCard
            // Drawn again once a saved plan is read, so it fades in with the plan counted rather than counting over to it.
            key={planRead === 'some' ? 'with-plans' : 'plain'}
            result={result}
            tier={tier}
            fetchedAt={data.fetchedAt}
            arrivalDelayMs={arrived ? ARRIVAL_LIFT_MS : 0}
            restored={!arrived && !answeredHere}
            untilRead={plansCheck ? 'unplanned' : undefined}
          />
          {plansCheck && <ResultSkeleton untilRead="planned" />}
          {/* Offered only once the student has their number, never over the sign-in or the questions. */}
          <InstallPrompt />
        </>
      ) : (
        <>
          <section data-until-read={keptCheck ? 'questions' : undefined} className="slip @container" role="status">
            <div className="flex h-10 items-center border-b border-rule bg-tile px-4">
              <h2 className="text-[14px] leading-none font-bold">Your result is locked</h2>
            </div>
            <div className="px-4 pt-3.5 pb-4">
              {lockedRange && <LockedRange low={lockedRange.low} high={lockedRange.high} />}
              <p className={`text-[14px] leading-[1.4] text-muted ${lockedRange ? 'mt-2.5' : ''}`}>
                {lockedRange ? 'Where you stand now. ' : ''}Answer above for the exact number.
              </p>
            </div>
          </section>
          {keptCheck && <ResultSkeleton untilRead="kept" />}
        </>
      )}

      <SubjectsCard semNo={data.currentSemNo} target={TARGET} available={subjectsAvailable} onLateIssue={onLateIssue} />

      {showHeadsUp && (
        <section data-until-read={result === null ? 'kept' : undefined} className="slip flex items-start gap-2.5 px-4 py-3.5" role="note">
          <InfoIcon size={16} className="mt-px text-muted" />
          <div className="min-w-0">
            <h2 className="text-[14px] leading-[18px] font-bold">Heads up</h2>
            {/* One note sits flush under the title; only a list of them takes bullets. */}
            {headsUp.length === 1 ? (
              <p className="mt-1 text-small">{headsUp[0]}</p>
            ) : (
              <ul className="mt-1 grid list-disc gap-1 pl-4 text-small marker:text-muted">
                {headsUp.map((note) => <li key={note}>{note}</li>)}
              </ul>
            )}
          </div>
        </section>
      )}

      {/* The calendar draws no box of its own: this slip is it. */}
      <section className="slip px-3 pt-2.5 pb-3.5 lg:col-start-2 lg:row-span-full lg:px-5 lg:pt-4 lg:pb-5">
        <MonthCalendar
          timetable={calendarTimetable}
          overrides={overrides}
          todayIso={todayIso}
          needsAnswerDates={needsAnswerDates}
          answerableKeys={ungradedKeys}
          onAnswer={onCalendarAnswer}
          plannableKeys={plannableKeys}
          plannedKeys={plannedKeys}
          plannedByDate={plannedByDate}
          onPlan={onPlan}
          onClearPlans={clearPlans}
          planEffect={planEffect}
        />
      </section>

      {SHOW_DATA_CHECK && <details className="slip">
        <summary className="flex min-h-14 flex-wrap items-center gap-x-2 gap-y-0.5 py-2 pr-3.5 pl-4">
          <span className="section-title">Data check</span>
          <span className="text-small text-muted">· compare with the portal</span>
        </summary>
        <div className="border-t border-rule p-4">
          <RawDataDump data={data} />
        </div>
      </details>}
    </div>
  );
}

/** Where the student stands while answers are missing. Each answer narrows it, and the numbers ease to their new values. */
function LockedRange({ low, high }: { low: number; high: number }) {
  const shownLow = useCountUp(low);
  const shownHigh = useCountUp(high);
  const final = `${low.toFixed(2)}–${high.toFixed(2)}%`;
  return (
    <>
      {/* Sized from the final text, so the widest range ("99.99–100.00%") stays on one line on a small phone and nothing jumps while it eases. */}
      <p aria-hidden="true" className="font-display leading-none tracking-[-.005em] whitespace-nowrap" style={{ fontSize: fitDisplaySize(final, 56, 32) }}>
        {shownLow.toFixed(2)}<span className="rng">–</span>{shownHigh.toFixed(2)}%
      </p>
      {/* Read once with the final numbers, not frame by frame while they ease. The caption under it says what they are. */}
      <p className="sr-only">{final}</p>
    </>
  );
}
