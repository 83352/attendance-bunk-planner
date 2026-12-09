'use client';

import { useMemo, useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import type { CalendarOverrides } from '@/lib/portal/calendar-overrides';
import type { PortalTimetableSession } from '@/lib/portal/campx-client';
import { portalMonthData, semesterBounds } from '@/lib/portal/month-data';
import type { Answer } from '@/lib/portal/saved-answers';
import { CalendarLegend, MONTH_NAMES, MonthGrid } from './MonthGrid';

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
  /** The planner's calendar: classes that can be planned and the planned ones (answerKeys), planned periods by date, and the handler. Only days with a class to plan open. */
  /** The calendar is out of sight (the Planner is over it): an open day closes, since a modal would still draw. */
  hidden?: boolean;
  plan?: { plannableKeys: ReadonlySet<string>; plannedKeys: ReadonlySet<string>; plannedByDate: ReadonlyMap<string, number>; onPlan: (keys: string[], planned: boolean) => void };
};

export function MonthCalendar({ timetable, overrides, todayIso, needsAnswerDates, answerableKeys, onAnswer, plan, hidden = false }: MonthCalendarProps) {
  const bounds = semesterBounds(timetable, overrides);
  const [viewKey, setViewKey] = useState<number | null>(null);
  // Null until the student changes month: the first paint is already in place, so it doesn't slide in.
  const [direction, setDirection] = useState<'next' | 'prev' | null>(null);
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const plannableKeys = plan?.plannableKeys;
  const plannableDates = useMemo(() => (plannableKeys ? new Set([...plannableKeys].map((key) => key.slice(0, 10))) : undefined), [plannableKeys]);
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

  const data = portalMonthData(timetable, overrides, bounds, viewYear, viewMonth, todayIso, needsAnswerDates, plan?.plannedByDate);
  const animateClass = direction === 'next' ? 'animate-month-next' : direction === 'prev' ? 'animate-month-prev' : '';
  const goTo = (nextKey: number, dir: 'next' | 'prev') => {
    setDirection(dir);
    setViewKey(nextKey);
    setExpandedDay(null);
  };

  return (
    <div>
      {/* The title sits 4px in from the tiles' edge, on the same line as the key; a tapped day opens in a pop-up.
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
          expandedDay={hidden ? null : expandedDay}
          onDayClick={setExpandedDay}
          onDayClose={() => setExpandedDay(null)}
          answerableKeys={answerableKeys}
          onAnswer={onAnswer}
          openableDates={plannableDates}
          plannableKeys={plannableKeys}
          plannedKeys={plan?.plannedKeys}
          onPlan={plan?.onPlan}
        />
      </div>
      <p className="mt-2.5 text-center text-caption text-muted">{plan ? 'Tap a day to plan bunks on it.' : 'Tap a day to see its classes.'}</p>
      <CalendarLegend planned={!!plan} />
    </div>
  );
}
