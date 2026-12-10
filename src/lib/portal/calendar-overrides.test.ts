import { describe, expect, it } from 'vitest';
import type { PortalSyncResult, PortalTimetableSession } from './campx-client';
import { loadCalendarOverrides, withinSemester, withoutExamDays } from './calendar-overrides';
import calendarFile from './calendar-overrides.json';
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

  it('adds the shared holidays from the semester start on, next to its own', () => {
    const file = {
      holidays: [{ name: 'Before', start: '2026-11-01', end: '2026-11-01' }, { name: 'Bhogi', start: '2027-01-14', end: '2027-01-14' }],
      '4': { start: '2026-11-30', holidays: [{ name: 'Own', start: '2026-12-25', end: '2026-12-25' }], specialSaturdays: [], exams: [] },
      '6': { start: '2026-12-14', specialSaturdays: [], exams: [] },
    };
    expect(loadCalendarOverrides(4, file)!.holidays.map((h) => h.name)).toEqual(['Own', 'Bhogi']);
    expect(loadCalendarOverrides(6, file)!.holidays.map((h) => h.name)).toEqual(['Bhogi']);
  });

  it('lets an exam take over a holiday on the same day', () => {
    const exams = [{ name: 'Mid 1', start: '2027-01-25', end: '2027-01-29', periodsPerDay: 2 as const }];
    expect(withoutExamDays([{ name: 'Republic Day', start: '2027-01-26', end: '2027-01-26' }], exams)).toEqual([]);
    expect(withoutExamDays([{ name: 'Break', start: '2027-01-22', end: '2027-02-02' }], exams)).toEqual([
      { name: 'Break', start: '2027-01-22', end: '2027-01-24' },
      { name: 'Break', start: '2027-01-30', end: '2027-02-02' },
    ]);
    expect(loadCalendarOverrides(4)!.holidays.map((h) => h.name)).not.toContain('Republic Day');
    expect(loadCalendarOverrides(6)!.holidays.map((h) => h.name)).toContain('Republic Day');
  });

  it('leaves an entry without a start as it is', () => {
    const entry = { holidays: [{ name: 'H', start: '2020-01-01', end: '2020-01-01' }], specialSaturdays: [], exams: [] };
    expect(withinSemester(entry)).toBe(entry);
  });
});

describe('the calendar file against the regulations', () => {
  // MR-25 and MR-22 Table 2: 8 weeks of classes, a mid-term week, 8 more weeks, another mid-term week.
  // Weeks run Monday to Saturday, so 8 weeks of classes end on the Saturday 54 days after a Monday.
  const days = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;
  const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
  const file = calendarFile as unknown as Record<string, { start?: string; exams: { name: string; start: string; end: string }[] }>;

  for (const sem of ['1', '2', '3', '4', '5', '6', '7', '8']) {
    it(`semester ${sem} follows the 8 + 1 + 8 + 1 week structure`, () => {
      const { start, exams } = file[sem];
      const mid1 = exams.find((e) => e.name === 'Mid 1')!;
      const mid2 = exams.find((e) => e.name === 'Mid 2')!;
      expect(weekday(start!)).toBe(1);
      for (const mid of [mid1, mid2]) {
        expect(weekday(mid.start)).toBe(1);
        expect(days(mid.start, mid.end)).toBeGreaterThanOrEqual(4); // Monday to Friday (five exams) or Saturday
        expect(days(mid.start, mid.end)).toBeLessThanOrEqual(5);
      }
      expect(days(start!, mid1.start)).toBe(8 * 7);
      expect(days(mid1.start, mid2.start)).toBe(9 * 7);
    });
  }
});

describe('semester 4 with the real calendar file', () => {
  // The portal has semester 4's own classes only, from Mon 30 Nov.
  const data: PortalSyncResult = {
    currentSemNo: 4,
    fetchedAt: 0,
    primaryAttendance: { numberOfClasses: 3, present: 3, absent: 0, totalSessionsIncludingActivity: 3, percentage: 100 },
    timetable: [session('2026-11-30'), session('2026-12-04'), session('2026-12-07')],
    callTimings: [],
  };
  const overrides = loadCalendarOverrides(4);

  it('never asks about semester 3’s working Saturdays', () => {
    expect(findUngradedPastSessions(data, new Date('2026-12-08T06:00:00Z'), overrides)).toEqual([]);
  });

  it('runs the calendar from the semester start, not semester 3’s exams, to the last mid-term', () => {
    expect(semesterBounds(data.timetable, overrides)).toEqual({ start: '2026-11-30', end: '2027-04-02' });
  });

  it('uses the almanac’s mid-term weeks as compulsory exam periods', () => {
    const now = new Date('2026-12-08T06:00:00Z');
    const result = calculateAttendance(buildCalculationInput(data, 75, { attended: 0, bunked: 0 }, now, overrides));
    // Mid 1 (25–29 Jan) and Mid 2 (29 Mar – 2 Apr): five exams each, two periods a day.
    expect(result.examPeriodsRemaining).toBe(20);
    expect(result.maximumBunks).toBe(0); // no regular classes on the portal yet, so nothing to bunk
  });
});
