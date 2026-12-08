import { describe, expect, it } from 'vitest';
import { calculateAttendance } from './engine';
import { lowestPoint } from './lowest-point';
import type { CalculationRequest, FuturePeriod } from './types';
import type { Weekday } from '../schedule/types';

/** Weekdays from Wed 9 Dec 2026 on, `perDay` periods each; `planned(dayIndex)` marks a day's periods as planned bunks. */
function request(held: number, attended: number, days: number, perDay: number, planned: (dayIndex: number) => boolean = () => false): CalculationRequest {
  const futurePeriods: FuturePeriod[] = [];
  const date = new Date('2026-12-09T00:00:00Z');
  for (let day = 0; day < days; ) {
    const weekday = date.getUTCDay() as Weekday;
    if (weekday !== 0 && weekday !== 6) {
      for (let period = 0; period < perDay; period++) futurePeriods.push({ date: date.toISOString().slice(0, 10), weekday, ...(planned(day) && { plannedBunk: true }) });
      day += 1;
    }
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return { targetPercentage: 75, held, attended, futurePeriods, exams: [] };
}

describe('lowestPoint', () => {
  it('finds the dip of a trip from tomorrow and the day it is back at 75%', () => {
    // 85/100 now, 20 days of 5 left; away the first 4 (Wed 9 – Mon 14 Dec).
    const trip = request(100, 85, 20, 5, (day) => day < 4);
    const point = lowestPoint(trip)!;
    expect(point.lowest.date).toBe('2026-12-14');
    expect(point.lowest.percentage).toBeCloseTo((85 / 120) * 100, 10);
    expect(point.belowNow).toBe(false);
    // Under 75% from the trip's 3rd day (85/115) until Thu 17 (100/135); back with Fri 18's classes (105/140).
    expect(point.belowSpans).toEqual([{ from: '2026-12-11', to: '2026-12-17' }]);
    expect(point.backFrom).toBe('2026-12-18');
    expect(point.finishesBelow).toBe(false);
    // The finish doesn't depend on when the bunks fall.
    expect(calculateAttendance(trip).finalPercentageAsPlanned).toBeCloseTo(82.5, 10);
  });

  it('shows no dip when the same trip comes after a week of classes', () => {
    const later = request(100, 85, 20, 5, (day) => day >= 5 && day < 9);
    const point = lowestPoint(later)!;
    expect(point.belowSpans).toEqual([]);
    expect(point.backFrom).toBeNull();
    expect(point.lowest.date).toBe('2026-12-21');
    expect(point.lowest.percentage).toBeCloseTo((110 / 145) * 100, 10);
    expect(calculateAttendance(later).finalPercentageAsPlanned).toBeCloseTo(82.5, 10);
  });

  it('agrees with the recovery date when there is no plan', () => {
    const behind = request(100, 70, 20, 5);
    const point = lowestPoint(behind)!;
    expect(point.belowNow).toBe(true);
    expect(point.backFrom).toBe(calculateAttendance(behind).recoveryToTarget.completesOn);
    expect(point.backFrom).toBe('2026-12-14');
  });

  it('reports a finish under the target, with no day back', () => {
    const point = lowestPoint(request(100, 75, 10, 5, () => true))!;
    expect(point.finishesBelow).toBe(true);
    expect(point.backFrom).toBeNull();
    expect(point.belowSpans).toEqual([{ from: '2026-12-09', to: '2026-12-22' }]);
  });

  it('counts a plan on an exam day as attended', () => {
    const exam = { ...request(100, 85, 3, 5, () => true), exams: [{ name: 'Mid 2', start: '2026-12-09', end: '2026-12-11', periodsPerDay: 2 as const }] };
    const point = lowestPoint(exam)!;
    expect(point.belowSpans).toEqual([]);
    expect(point.lowest.percentage).toBeCloseTo((90 / 105) * 100, 10);
  });

  it('keeps the earliest day on a tie', () => {
    // 1/2 now; Wed: a planned period (1/3); Thu: 1 attended, 2 planned (2/6, the same).
    const tie: CalculationRequest = {
      targetPercentage: 75,
      held: 2,
      attended: 1,
      exams: [],
      futurePeriods: [
        { date: '2026-12-09', weekday: 3, plannedBunk: true },
        { date: '2026-12-10', weekday: 4 },
        { date: '2026-12-10', weekday: 4, plannedBunk: true },
        { date: '2026-12-10', weekday: 4, plannedBunk: true },
      ],
    };
    expect(lowestPoint(tie)!.lowest.date).toBe('2026-12-09');
  });

  it('is null with nothing left, and never divides by zero at the start of a semester', () => {
    expect(lowestPoint(request(100, 85, 0, 5))).toBeNull();
    const fresh = lowestPoint(request(0, 0, 2, 5))!;
    expect(fresh.belowNow).toBe(false);
    expect(fresh.lowest.percentage).toBe(100);
  });
});
