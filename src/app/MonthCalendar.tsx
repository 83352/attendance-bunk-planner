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
};

export function MonthCalendar({ timetable, overrides, todayIso, needsAnswerDates, answerableKeys, onAnswer }: MonthCalendarProps) {
  const bounds = semesterBounds(timetable, overrides);
  const [viewKey, setViewKey] = useState<number | null>(null);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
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

  const data = portalMonthData(timetable, overrides, bounds, viewYear, viewMonth, todayIso, needsAnswerDates);
  const animateClass = direction === 'next' ? 'animate-month-in-next' : 'animate-month-in-prev';
  const goTo = (nextKey: number, dir: 'next' | 'prev') => {
    setDirection(dir);
    setViewKey(nextKey);
    setExpandedDay(null);
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 key={clampedKey} className={`m-0 heading text-[20px] leading-none ${animateClass}`}>{MONTH_NAMES[viewMonth]} {viewYear}</h2>
        <div className="flex shrink-0 gap-2">
          {clampedKey !== todayKey && (
            <button type="button" onClick={() => goTo(todayKey, clampedKey > todayKey ? 'prev' : 'next')} className="chip">Today</button>
          )}
          <button type="button" onClick={() => goTo(clampedKey - 1, 'prev')} disabled={clampedKey <= startKey} className="chip inline-flex items-center justify-center !px-0" aria-label="Previous month"><ChevronLeftIcon /></button>
          <button type="button" onClick={() => goTo(clampedKey + 1, 'next')} disabled={clampedKey >= endKey} className="chip inline-flex items-center justify-center !px-0" aria-label="Next month"><ChevronRightIcon /></button>
        </div>
      </div>
      <CalendarLegend />
      <div key={clampedKey} className={animateClass}>
        <MonthGrid
          data={data}
          showHeading={false}
          sessionsByDate={sessionsByDate}
          todayIso={todayIso}
          expandedDay={expandedDay}
          onDayClick={(iso) => setExpandedDay((prev) => (prev === iso ? null : iso))}
          answerableKeys={answerableKeys}
          onAnswer={onAnswer}
        />
      </div>
      <p className="mt-2 mb-0 text-center font-term text-[12px] text-muted">Tap a day to see its classes.</p>
    </div>
  );
}
