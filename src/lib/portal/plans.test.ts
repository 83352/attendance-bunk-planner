import { describe, expect, it } from 'vitest';
import { calculateAttendance } from '@/domain/attendance/engine';
import type { PortalSyncResult, PortalTimetableSession } from './campx-client';
import { answerKey } from './saved-answers';
import { addAway, EMPTY_PLAN, parsePlan, planCoverage, removeAway, removeDay, rollTag, serializePlan, setClasses, type Plan } from './plans';
import { buildCalculationInput, plannableSessions } from './to-calculation-input';

const today = '2026-12-08';
const now = new Date('2026-12-08T05:00:00.000Z');

function session(date: string, fromTime: string, periods: number[], extra: Partial<PortalTimetableSession> = {}): PortalTimetableSession {
  return { date, day: 'X', fromTime, toTime: '', periods, subjectName: `S${fromTime}`, subjectCode: '', facultyNames: [], groupName: null, isSuspended: false, completed: false, attended: null, ...extra };
}

// Wed 9 – Fri 11 Dec: two classes a day (a 3-period lab on Thursday), one suspended on Friday.
const timetable = [
  session('2026-12-08', '09:10:00', [1]),
  session('2026-12-09', '09:10:00', [1]),
  session('2026-12-09', '10:10:00', [2]),
  session('2026-12-10', '09:10:00', [1]),
  session('2026-12-10', '10:10:00', [2, 3, 4]),
  session('2026-12-11', '09:10:00', [1]),
  session('2026-12-11', '10:10:00', [2], { isSuspended: true }),
];
const plannable = plannableSessions(timetable, now, null).filter((s) => s.date <= '2026-12-11');
const options = { todayIso: today, exams: [], lastListed: '2026-12-11', semesterEnd: '2026-12-31' };
const key = (date: string, fromTime: string) => answerKey({ date, fromTime, subjectName: `S${fromTime}` });

describe('parsePlan', () => {
  const roll = rollTag('24261a05a1');

  it('reads back what serializePlan writes, for the same student only', () => {
    const plan: Plan = { away: [{ from: '2026-12-14', to: '2026-12-18' }], classes: [key('2026-12-09', '09:10:00')], except: [key('2026-12-15', '09:10:00')] };
    const raw = serializePlan(plan, roll);
    expect(parsePlan(raw, today, roll)).toEqual(plan);
    expect(parsePlan(raw, today, rollTag('24261A05A2'))).toEqual(EMPTY_PLAN);
    expect(rollTag(' 24261A05A1 ')).toBe(roll);
  });

  it('reads anything unusable as no plan', () => {
    for (const raw of [null, 'garbage', '[]', '["2026-12-09|09:10:00|Maths"]', '{"v":1}', '{"v":2,"away":"x","classes":{}}']) {
      expect(parsePlan(raw, today, null)).toEqual(EMPTY_PLAN);
    }
    expect(serializePlan(EMPTY_PLAN, roll)).toBeNull();
  });

  it('orders and joins stretches, keeps a trip in progress and drops what is over', () => {
    const raw = JSON.stringify({
      v: 2,
      away: [{ from: '2026-12-20', to: '2026-12-16' }, { from: '2026-12-01', to: '2026-12-08' }, { from: '2026-12-07', to: '2026-12-09' }, { from: '2026-12-21', to: '2026-12-22' }],
      classes: ['2026-12-08|09:10:00|S', '2026-12-09|09:10:00|S', 'nonsense', 4],
      except: ['2026-12-09|09:10:00|S', '2026-12-17|09:10:00|S'],
    });
    expect(parsePlan(raw, today, null)).toEqual({
      away: [{ from: '2026-12-07', to: '2026-12-09' }, { from: '2026-12-16', to: '2026-12-22' }],
      classes: ['2026-12-09|09:10:00|S'],
      except: ['2026-12-17|09:10:00|S'],
    });
  });
});

describe('plan edits', () => {
  const trip: Plan = { away: [{ from: '2026-12-09', to: '2026-12-11' }], classes: [], except: [] };

  it('takes a class inside a stretch off as an exception, and puts it back', () => {
    const off = setClasses(trip, [{ date: '2026-12-10', key: 'k' }], false);
    expect(off).toEqual({ ...trip, except: ['k'] });
    expect(setClasses(off, [{ date: '2026-12-10', key: 'k' }], true)).toEqual(trip);
    expect(setClasses(EMPTY_PLAN, [{ date: '2026-12-15', key: 'j' }], true)).toEqual({ away: [], classes: ['j'], except: [] });
  });

  it('joins a stretch to one it touches, covering every class in it', () => {
    const plan: Plan = { ...trip, classes: ['2026-12-14|09:10:00|S', '2026-12-20|09:10:00|S'], except: ['2026-12-10|09:10:00|S'] };
    expect(addAway(plan, '2026-12-15', '2026-12-12')).toEqual({
      away: [{ from: '2026-12-09', to: '2026-12-15' }],
      classes: ['2026-12-20|09:10:00|S'],
      except: ['2026-12-10|09:10:00|S'],
    });
  });

  it('splits a stretch around a day taken off, and removes a stretch with its exceptions', () => {
    expect(removeDay(trip, '2026-12-10').away).toEqual([{ from: '2026-12-09', to: '2026-12-09' }, { from: '2026-12-11', to: '2026-12-11' }]);
    expect(removeDay(trip, '2026-12-09').away).toEqual([{ from: '2026-12-10', to: '2026-12-11' }]);
    expect(removeAway({ ...trip, except: ['2026-12-10|09:10:00|S', '2026-12-20|09:10:00|S'] }, trip.away[0]))
      .toEqual({ away: [], classes: [], except: ['2026-12-20|09:10:00|S'] });
  });
});

describe('planCoverage', () => {
  it('counts periods of covered classes once, never today, suspended or excepted ones', () => {
    const plan: Plan = {
      away: [{ from: '2026-12-08', to: '2026-12-10' }, { from: '2026-12-10', to: '2026-12-11' }],
      classes: [key('2026-12-09', '09:10:00'), 'gone|09:10:00|S'],
      except: [key('2026-12-09', '10:10:00')],
    };
    const coverage = planCoverage(plannable, plan, options);
    expect([...coverage.keys].sort()).toEqual([key('2026-12-09', '09:10:00'), key('2026-12-10', '09:10:00'), key('2026-12-10', '10:10:00'), key('2026-12-11', '09:10:00')].sort());
    expect(coverage.periods).toBe(6);
    expect([...coverage.byDate]).toEqual([['2026-12-09', 1], ['2026-12-10', 4], ['2026-12-11', 1]]);
    expect(coverage.unmatched).toBe(1);
    expect(coverage.ranges[0]).toMatchObject({ periods: 5, includesToday: true, unlistedFrom: null });
  });

  it('flags exams and days CampX hasn’t listed yet inside a stretch', () => {
    const plan: Plan = { away: [{ from: '2026-12-10', to: '2026-12-16' }], classes: [], except: [] };
    const exams = [{ name: 'Mid 2', start: '2026-12-15', end: '2026-12-19', periodsPerDay: 2 as const }];
    expect(planCoverage(plannable, plan, { ...options, exams }).ranges[0]).toMatchObject({
      periods: 5,
      exams: [{ name: 'Mid 2', from: '2026-12-15', to: '2026-12-16' }],
      includesToday: false,
      unlistedFrom: '2026-12-12',
    });
  });

  it('matches what the engine takes off the budget', () => {
    const data: PortalSyncResult = {
      currentSemNo: 4,
      fetchedAt: 0,
      callTimings: [],
      primaryAttendance: { numberOfClasses: 100, present: 85, absent: 15, totalSessionsIncludingActivity: 100, percentage: 85 },
      timetable,
    };
    const plan: Plan = { away: [{ from: '2026-12-08', to: '2026-12-11' }], classes: [], except: [key('2026-12-10', '09:10:00')] };
    const coverage = planCoverage(plannableSessions(timetable, now, null), plan, options);
    const result = calculateAttendance(buildCalculationInput(data, 75, { attended: 0, bunked: 0 }, now, null, coverage.keys));
    expect(result.plannedBunks).toBe(coverage.periods);
    expect(coverage.periods).toBe(6);
  });
});
