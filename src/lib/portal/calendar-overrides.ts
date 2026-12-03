import type { ExamPeriod, Holiday, SpecialSaturday } from '@/domain/schedule/types';
import calendar from './calendar-overrides.json';

/**
 * Calendar facts the portal is slow to publish (a holiday called the night
 * before, a special Saturday, the next mid's dates), kept in
 * `calendar-overrides.json` by CampX semester number and edited by hand. They're patches: the portal
 * always wins once it has caught up (see `patchedTimetable`).
 */
export type CalendarOverrides = {
  /** The semester's first day (YYYY-MM-DD), if known. Entries dated before it are dropped when loading. */
  start?: string;
  holidays: Holiday[];
  specialSaturdays: SpecialSaturday[];
  exams: ExamPeriod[];
  /** Portal sessions that are bugs (shouldn't exist): dropped if the portal hasn't graded them. `fromTime` is "HH:MM". */
  ignoredSessions?: { date: string; subjectName: string; fromTime: string; reason?: string }[];
};

/**
 * Keeps only what falls on or after the semester's start. A working Saturday
 * left over from an earlier semester would otherwise be copied from this
 * semester's timetable and asked about as an unmarked class.
 */
export function withinSemester(entry: CalendarOverrides): CalendarOverrides {
  const { start } = entry;
  if (!start) return entry;
  return {
    ...entry,
    holidays: entry.holidays.filter((holiday) => holiday.end >= start),
    specialSaturdays: entry.specialSaturdays.filter((special) => special.date >= start),
    exams: entry.exams.filter((exam) => exam.end >= start),
    ignoredSessions: entry.ignoredSessions?.filter((ignored) => ignored.date >= start),
  };
}

/** The entry for this CampX semester, or `null` when the file has none, so the result can say so instead of silently skipping patches. */
export function loadCalendarOverrides(semNo: number, file: Record<string, unknown> = calendar): CalendarOverrides | null {
  const entry = file[String(semNo)];
  return entry ? withinSemester(entry as CalendarOverrides) : null;
}
