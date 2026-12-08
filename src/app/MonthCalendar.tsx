'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import type { CalendarOverrides } from '@/lib/portal/calendar-overrides';
import type { PortalTimetableSession } from '@/lib/portal/campx-client';
import { portalMonthData, semesterBounds } from '@/lib/portal/month-data';
import type { Answer } from '@/lib/portal/saved-answers';
import { CalendarLegend, MONTH_NAMES, MonthGrid } from './MonthGrid';
import { Phrases } from './Phrases';

/** Encodes a year+month pair as one comparable integer for clamping/stepping. */
function monthKey(year: number, month: number): number {
  return year * 12 + month;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Single-month semester calendar, built from the synced portal timetable
 * (with the manual calendar's holidays/exams/special Saturdays on top).
 * Shows the current month, highlighting today, with Prev/Next arrows clamped
 * to the semester's range.
 */
type MonthCalendarProps = {
  timetable: PortalTimetableSession[];
  overrides: CalendarOverrides | null;
  /** Today in India (YYYY-MM-DD), from the page's clock so the calendar and the result agree on what "today" is. */
  todayIso: string;
  /** Days with a past period still waiting for the student's answer: marked with a "?". */
  needsAnswerDates?: ReadonlySet<string>;
  /** Keys (see answerKey) of periods the student can answer from a tapped day, and the handler. */
  answerableKeys?: ReadonlySet<string>;
  onAnswer?: (session: PortalTimetableSession, answer: Answer) => void;
  /** Planning: the classes that can be planned as bunks (answerKeys), the planned ones, and their periods by date. */
  plannableKeys?: ReadonlySet<string>;
  plannedKeys?: ReadonlySet<string>;
  plannedByDate?: ReadonlyMap<string, number>;
  onPlan?: (keys: string[], planned: boolean) => void;
  onClearPlans?: () => void;
  /** What the plan does to the result ("9 more you can bunk"). */
  planEffect?: string | null;
};

export function MonthCalendar({ timetable, overrides, todayIso, needsAnswerDates, answerableKeys, onAnswer, plannableKeys, plannedKeys, plannedByDate, onPlan, onClearPlans, planEffect }: MonthCalendarProps) {
  const bounds = semesterBounds(timetable, overrides);
  const [viewKey, setViewKey] = useState<number | null>(null);
  // Null until the student changes month: the first paint is already in place, so it doesn't slide in.
  const [direction, setDirection] = useState<'next' | 'prev' | null>(null);
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);
  // Asking moves focus to Keep, the safe answer; Keep hands it back to Clear.
  const keepRef = useRef<HTMLButtonElement>(null);
  const clearRef = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);
  useEffect(() => {
    if (confirmingClear) keepRef.current?.focus();
    else if (wasConfirming.current) clearRef.current?.focus();
    wasConfirming.current = confirmingClear;
  }, [confirmingClear]);
  const sessionsByDate = useMemo(() => {
    const map = new Map<string, PortalTimetableSession[]>();
    for (const session of timetable) map.set(session.date, [...(map.get(session.date) ?? []), session]);
    return map;
  }, [timetable]);
  if (!bounds) return null;

  const startDate = new Date(`${bounds.start}T00:00:00Z`);
  const endDate = new Date(`${bounds.end}T00:00:00Z`);
  const startKey = monthKey(startDate.getUTCFullYear(), startDate.getUTCMonth());
  const endKey = monthKey(endDate.getUTCFullYear(), endDate.getUTCMonth());
  const today = new Date(`${todayIso}T00:00:00Z`);
  const todayKey = clamp(monthKey(today.getUTCFullYear(), today.getUTCMonth()), startKey, endKey);
  const clampedKey = clamp(viewKey ?? todayKey, startKey, endKey);
  const viewYear = Math.floor(clampedKey / 12);
  const viewMonth = ((clampedKey % 12) + 12) % 12;

  const data = portalMonthData(timetable, overrides, bounds, viewYear, viewMonth, todayIso, needsAnswerDates, plannedByDate);
  const plannedPeriods = [...(plannedByDate?.values() ?? [])].reduce((sum, periods) => sum + periods, 0);
  const animateClass = direction === 'next' ? 'animate-month-next' : direction === 'prev' ? 'animate-month-prev' : '';
  const goTo = (nextKey: number, dir: 'next' | 'prev') => {
    setDirection(dir);
    setViewKey(nextKey);
    setExpandedDay(null);
  };

  return (
    <div>
      {/* The title sits 4px in from the tiles' edge, on the same line as the key and the day details below.
          Today is a little narrower than other buttons, so "November 2026" still fits beside all three on a 375px phone;
          on a narrower one the year wraps under the month, inside the 44px row. */}
      <div className="flex items-center justify-between gap-2">
        <h2 key={clampedKey} className={`section-title min-w-0 pl-1 ${animateClass}`}>{MONTH_NAMES[viewMonth]} {viewYear}</h2>
        <div className="flex shrink-0 gap-2">
          {clampedKey !== todayKey && (
            <button type="button" onClick={() => goTo(todayKey, clampedKey > todayKey ? 'prev' : 'next')} className="btn-secondary animate-appear px-2.5">Today</button>
          )}
          <button type="button" onClick={() => goTo(clampedKey - 1, 'prev')} disabled={clampedKey <= startKey} className="btn-secondary size-11 px-0" aria-label="Previous month"><ChevronLeftIcon size={16} /></button>
          <button type="button" onClick={() => goTo(clampedKey + 1, 'next')} disabled={clampedKey >= endKey} className="btn-secondary size-11 px-0" aria-label="Next month"><ChevronRightIcon size={16} /></button>
        </div>
      </div>
      {/* Keyed, so a month change remounts the weeks and replays their slide (MonthGrid reads the direction). */}
      <div key={clampedKey} data-month-dir={direction ?? undefined}>
        <MonthGrid
          data={data}
          showHeading={false}
          sessionsByDate={sessionsByDate}
          todayIso={todayIso}
          expandedDay={expandedDay}
          onDayClick={(iso) => setExpandedDay((prev) => (prev === iso ? null : iso))}
          answerableKeys={answerableKeys}
          onAnswer={onAnswer}
          plannableKeys={plannableKeys}
          plannedKeys={plannedKeys}
          onPlan={onPlan}
          planEffect={planEffect}
        />
      </div>
      {plannedPeriods > 0 ? (
        // The whole plan in one line, and the way to drop it: Clear asks once, in place.
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 px-1">
          {confirmingClear ? (
            <>
              <span className="text-caption font-semibold text-ink">Clear every planned bunk?</span>
              <span className="flex gap-4">
                <button type="button" onClick={() => { onClearPlans?.(); setConfirmingClear(false); }} className="btn-quiet">Clear</button>
                <button ref={keepRef} type="button" onClick={() => setConfirmingClear(false)} className="btn-quiet-muted">Keep</button>
              </span>
            </>
          ) : (
            <>
              <span className="min-w-0 flex-1 text-caption text-muted">
                <Phrases parts={[`${plannedPeriods} period${plannedPeriods !== 1 ? 's' : ''} planned`, planEffect]} />
              </span>
              <button ref={clearRef} type="button" onClick={() => setConfirmingClear(true)} className="btn-quiet-muted">Clear</button>
            </>
          )}
        </div>
      ) : (
        <p className="mt-2.5 text-center text-caption text-muted">{onPlan ? 'Tap a day to see its classes or plan a bunk.' : 'Tap a day to see its classes.'}</p>
      )}
      <CalendarLegend />
    </div>
  );
}
