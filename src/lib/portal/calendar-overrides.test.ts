import { describe, expect, it } from 'vitest';
import type { PortalSyncResult, PortalTimetableSession } from './campx-client';
import { loadCalendarOverrides, withinSemester } from './calendar-overrides';
import { semesterBounds } from './month-data';
import { calculateAttendance } from '@/domain/attendance/engine';
import { buildCalculationInput, findUngradedPastSessions } from './to-calculation-input';

const session = (date: string): PortalTimetableSession => ({
  date, day: 'X', fromTime: '09:00:00', toTime: '10:00:00', periods: [1], subjectName: 'Maths', subjectCode: 'M',
  facultyNames: [], groupName: null, isSuspended: false, completed: true, attended: true,
});

describe('loadCalendarOverrides', () => {
  it('looks entries up by semester number, and says when there is none', () => {
    expect(loadCalendarOverrides(3)?.holidays.length).toBeGreaterThan(0);
    expect(loadCalendarOverrides(4)?.start).toBe('2026-11-30');
    expect(loadCalendarOverrides(9)).toBeNull();
  });

  it('drops entries dated before the semester start, keeping ones that run into it', () => {
    const file = {
      '4': {
        start: '2026-11-30',
        holidays: [{ name: 'Old', start: '2026-10-02', end: '2026-10-02' }, { name: 'Spans', start: '2026-11-28', end: '2026-12-01' }],
        specialSaturdays: [{ date: '2026-10-10', copiedWeekday: 5 }, { date: '2026-12-12', copiedWeekday: 1 }],
        exams: [{ name: 'Mid 2', start: '2026-11-02', end: '2026-11-07', periodsPerDay: 2 }, { name: 'Mid 1', start: '2027-01-18', end: '2027-01-23', periodsPerDay: 2 }],
        ignoredSessions: [{ date: '2026-07-18', subjectName: 'X', fromTime: '11:15' }],
      },
    };
    const entry = loadCalendarOverrides(4, file)!;
    expect(entry.holidays.map((h) => h.name)).toEqual(['Spans']);
    expect(entry.specialSaturdays.map((s) => s.date)).toEqual(['2026-12-12']);
    expect(entry.exams.map((e) => e.name)).toEqual(['Mid 1']);
    expect(entry.ignoredSessions).toEqual([]);
  });

  it('leaves an entry without a start as it is', () => {
    const entry = { holidays: [{ name: 'H', start: '2020-01-01', end: '2020-01-01' }], specialSaturdays: [], exams: [] };
    expect(withinSemester(entry)).toBe(entry);
  });
});

describe('semester 4 with the real calendar file', () => {
  // The portal has semester 4's own classes only, from Mon 30 Nov.
  const data: PortalSyncResult = {
    currentSemNo: 4,
    primaryAttendance: { numberOfClasses: 3, present: 3, absent: 0, totalSessionsIncludingActivity: 3, percentage: 100 },
    timetable: [session('2026-11-30'), session('2026-12-04'), session('2026-12-07')],
    callTimings: [],
  };
  const overrides = loadCalendarOverrides(4);

  it('never asks about semester 3’s working Saturdays', () => {
    expect(findUngradedPastSessions(data, new Date('2026-12-08T06:00:00Z'), overrides)).toEqual([]);
  });

  it('runs the calendar from the semester start, not semester 3’s exams, to the last mid-term', () => {
    expect(semesterBounds(data.timetable, overrides)).toEqual({ start: '2026-11-30', end: '2027-04-03' });
  });

  it('uses the almanac’s mid-term weeks as compulsory exam periods', () => {
    const now = new Date('2026-12-08T06:00:00Z');
    const result = calculateAttendance(buildCalculationInput(data, 75, { attended: 0, bunked: 0 }, now, overrides));
    // Mid 1 (25–30 Jan) and Mid 2 (29 Mar – 3 Apr): six days each, two periods a day.
    expect(result.examPeriodsRemaining).toBe(24);
    expect(result.maximumBunks).toBe(0); // no regular classes on the portal yet, so nothing to bunk
  });
});
