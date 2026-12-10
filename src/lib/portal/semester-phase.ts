import type { AttendanceResult } from '@/domain/attendance/types';
import { addDays } from '@/domain/schedule/calendar';
import type { CalendarOverrides } from './calendar-overrides';

/**
 * Where the student's semester stands, so the page never gives bunk advice
 * that can't apply:
 * - `waiting`: nothing marked yet and no classes listed, so there's nothing to work out
 *   (CampX has moved the student up but not published the timetable, or the semester starts later);
 * - `started`: nothing marked yet, but classes are listed, so the budget can be worked out;
 * - `over`: no classes left and the semester's last day (class or exam) is past;
 * - `running`: everything else.
 */
export type SemesterPhase = 'waiting' | 'started' | 'over' | 'running';

export function semesterPhase(result: AttendanceResult, todayIso: string, semesterEnd: string | null): SemesterPhase {
  if (result.heldPeriods === 0) return result.regularRemainingPeriods > 0 ? 'started' : 'waiting';
  if (result.remainingPeriods === 0 && (semesterEnd === null || todayIso > semesterEnd)) return 'over';
  return 'running';
}

/** Longer than any semester runs: a `start` older than this was most likely never updated for this year. */
const STALE_START_DAYS = 210;

/**
 * Whether the file's start for this semester looks a year out of date. Semester numbers repeat every
 * year, so each `start` has to be moved forward by hand; a forgotten one carries last year's exams.
 */
export function hasStaleStart(overrides: CalendarOverrides | null, todayIso: string): boolean {
  return overrides?.start !== undefined && addDays(overrides.start, STALE_START_DAYS) < todayIso;
}
