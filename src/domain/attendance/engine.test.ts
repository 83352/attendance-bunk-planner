import { describe, expect, it } from 'vitest';
import { datesBetween } from '../schedule/calendar';
import type { DatedPeriod, ExamPeriod, Weekday } from '../schedule/types';
import { calculateAttendance } from './engine';

/** One period per entry, for every date in the range, using that weekday's count. */
function periods(start: string, end: string, perWeekday: Partial<Record<Weekday, number>>): DatedPeriod[] {
  return datesBetween(start, end).flatMap((date) => {
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay() as Weekday;
    return Array.from({ length: perWeekday[weekday] ?? 0 }, () => ({ date, weekday }));
  });
}

const MON_TO_FRI = { 1: 5, 2: 6, 3: 5, 4: 5, 5: 5 } as const;
/** Mon 24 – Sun 30 Aug 2026: days of 5, 6, 5, 5 and 5 periods (26 in all). */
const week = periods('2026-08-24', '2026-08-30', MON_TO_FRI);

const run = (held: number, attended: number, targetPercentage = 75, futurePeriods = week, exams: ExamPeriod[] = []) =>
  calculateAttendance({ held, attended, targetPercentage, futurePeriods, exams });

describe('attendance engine', () => {
  it('rejects an out-of-range target and non-numeric counts', () => {
    expect(() => run(100, 80, 101)).toThrow('Target attendance must be between 0 and 100.');
    expect(() => run(Number.NaN, 80)).toThrow('Held and attended periods must be numbers.');
  });

  it('works the percentage out from the counts, and never lets attended exceed held', () => {
    expect(run(100, 80).currentPercentage).toBeCloseTo(80);
    expect(run(0, 0).currentPercentage).toBe(0);
    const inconsistent = run(10, 12);
    expect(inconsistent.attendedPeriods).toBe(10);
    expect(inconsistent.currentPercentage).toBe(100);
  });

  it('calculates conservative maximum bunks', () => {
    // 80 + 26 − 0.75 × 126 = 11.5, rounded down.
    const result = run(100, 80);
    expect(result.maximumBunks).toBe(11);
    expect(result.finalPercentageAtMaximumBunks).toBeCloseTo((95 / 126) * 100);
    expect(result.finalPercentageAtMaximumBunks).toBeGreaterThanOrEqual(75);
  });

  it('allows a lower target to produce more bunks', () => {
    expect(run(100, 80, 70).maximumBunks).toBeGreaterThan(run(100, 80).maximumBunks);
  });

  it('works out recovery below the target: how many classes, how many days, and when', () => {
    // 28 of 40 is 70%; (0.75 × 40 − 28) / 0.25 = 8 classes. Mon has 5, Tue 6.
    const result = run(40, 28);
    expect(result.recoveryTo75).toMatchObject({ periodsRequired: 8, reachable: true, minimumCollegeDays: 2, completesOn: '2026-08-25' });
  });

  it('reports an unreachable recovery target', () => {
    const result = run(10, 0, 100);
    expect(result.recoveryToTarget.reachable).toBe(false);
    expect(result.recoveryToTarget.periodsRequired).toBeNull();
    expect(result.recoveryToTarget.minimumCollegeDays).toBeNull();
  });

  it('handles no remaining periods without division errors', () => {
    const result = run(100, 80, 75, []);
    expect(result.remainingPeriods).toBe(0);
    expect(result.maximumBunks).toBe(0);
    expect(result.periodsPerWeek).toBe(0);
    expect(result.fullDaysRange).toEqual({ min: 0, max: 0 });
  });

  it('reports zero bunks and zero days when there is no slack', () => {
    // 69 + 26 − 94.5 = 0.5, rounded down.
    const result = run(100, 69);
    expect(result.maximumBunks).toBe(0);
    expect(result.fullDaysRange.min).toBe(0);
  });
});

describe('exam periods', () => {
  const midTwo: ExamPeriod = { name: 'Mid 2', start: '2026-11-02', end: '2026-11-07', periodsPerDay: 2 };
  const examWeek = periods('2026-11-02', '2026-11-04', { 1: 2, 2: 2, 3: 2 });

  it('never lets the bunk budget exceed the regular periods left', () => {
    // Uncapped, 290 + 7 − 0.75 × 307 would allow 66 bunks; only one regular period is left.
    const future = [...examWeek, ...periods('2026-11-09', '2026-11-09', { 1: 1 })];
    const result = run(300, 290, 75, future, [midTwo]);
    expect(result.regularRemainingPeriods).toBe(1);
    expect(result.examPeriodsRemaining).toBe(6);
    expect(result.maximumBunks).toBe(1);
    expect(result.finalPercentageAtMaximumBunks).toBeCloseTo(((290 + 7 - 1) / 307) * 100);
  });

  it('gives no bunks and no days you can miss when only exams are left', () => {
    const result = run(100, 100, 0, examWeek, [midTwo]);
    expect(result.maximumBunks).toBe(0);
    expect(result.fullDaysRange).toEqual({ min: 0, max: 0 });
    expect(result.teachingWeeks).toBe(0);
  });

  it('does not count an exam week as a week when averaging bunks per week', () => {
    const exam: ExamPeriod = { name: 'Mid sem', start: '2026-09-07', end: '2026-09-11', periodsPerDay: 2 };
    const plain = run(100, 90, 75, periods('2026-08-24', '2026-09-13', MON_TO_FRI));
    const withExam = run(100, 90, 75, [...periods('2026-08-24', '2026-09-06', MON_TO_FRI), ...periods('2026-09-07', '2026-09-11', { 1: 2, 2: 2, 3: 2, 4: 2, 5: 2 })], [exam]);
    expect(plain.teachingWeeks).toBe(3);
    expect(withExam.teachingWeeks).toBe(2);
    expect(withExam.periodsPerWeek).toBeCloseTo(withExam.maximumBunks / 2);
  });

  it('keeps exam periods in the budget total but leaves exam days out of the days you can miss', () => {
    // Four regular days of 2 periods, plus one 4-period exam day.
    const future = [
      ...periods('2026-01-05', '2026-01-06', { 1: 2, 2: 2 }),
      ...periods('2026-01-12', '2026-01-12', { 1: 4 }),
      ...periods('2026-01-13', '2026-01-14', { 2: 2, 3: 2 }),
    ];
    const result = run(10, 10, 75, future, [{ name: 'Mid', start: '2026-01-12', end: '2026-01-12', periodsPerDay: 4 }]);
    expect(result.remainingPeriods).toBe(12);
    expect(result.maximumBunks).toBe(5);
    // Heaviest-first would pick the 4-period exam day if it weren't excluded.
    expect(result.fullDaysRange.min).toBe(2);
  });
});

describe('days you can miss', () => {
  it('converts the bunk budget into whole college days', () => {
    // Budget 11; the days run 6, 5, 5, 5, 5. Two days (11) fit, a third would not.
    expect(run(100, 80).fullDaysRange).toEqual({ min: 2, max: 2 });
  });

  // The guarantee the number carries: skipping ANY n days, in any combination,
  // stays inside the budget. That holds exactly when the n longest days fit.
  const longestDaysFit = (future: DatedPeriod[], attended: number) => {
    const result = run(100, attended, 75, future);
    const periodsByDate = new Map<string, number>();
    for (const period of future) periodsByDate.set(period.date, (periodsByDate.get(period.date) ?? 0) + 1);
    const longestFirst = [...periodsByDate.values()].sort((a, b) => b - a);
    const sum = (days: number[]) => days.reduce((total, value) => total + value, 0);
    const days = result.fullDaysRange.min;
    return { worstCase: sum(longestFirst.slice(0, days)), oneMore: sum(longestFirst.slice(0, days + 1)), budget: result.maximumBunks, days, daysAvailable: longestFirst.length };
  };

  it('stays within budget even if the longest days are the ones skipped', () => {
    const { worstCase, budget } = longestDaysFit(week, 100);
    expect(worstCase).toBeLessThanOrEqual(budget);
  });

  it('counts as many days as the budget allows, not fewer', () => {
    const { oneMore, budget, days, daysAvailable } = longestDaysFit(week, 80);
    expect(days).toBeLessThan(daysAvailable);
    expect(oneMore).toBeGreaterThan(budget);
  });

  it('holds the guarantee on an uneven timetable', () => {
    // Mon 4, Tue 5, Wed 6, Thu 6, Fri 3: the case where calendar order and heaviest-first disagree.
    const uneven = periods('2026-08-24', '2026-09-30', { 1: 4, 2: 5, 3: 6, 4: 6, 5: 3 });
    const { worstCase, oneMore, budget, days, daysAvailable } = longestDaysFit(uneven, 85);
    expect(days).toBeGreaterThan(0);
    expect(worstCase).toBeLessThanOrEqual(budget);
    if (days < daysAvailable) expect(oneMore).toBeGreaterThan(budget);
  });

  describe('the range and weekday load', () => {
    // Mon: 1 period, Tue: 3, Wed: 2 (regular), plus a 2-period exam day on Thu.
    const future = [...periods('2026-01-05', '2026-01-07', { 1: 1, 2: 3, 3: 2 }), ...periods('2026-01-08', '2026-01-08', { 4: 2 })];
    const exams: ExamPeriod[] = [{ name: 'Mid', start: '2026-01-08', end: '2026-01-08', periodsPerDay: 2 }];
    const at50 = (held: number, attended: number) => run(held, attended, 50, future, exams);

    it('gives a strict range when days differ in length (heaviest-first floor, lightest-first ceiling)', () => {
      // A budget of 3 covers the 3-period day alone, or the 1- and 2-period days together.
      const result = at50(10, 4);
      expect(result.maximumBunks).toBe(3);
      expect(result.fullDaysRange).toEqual({ min: 1, max: 2 });
    });

    it('is a single number when every day has the same length', () => {
      const even = run(10, 6, 50, periods('2026-01-05', '2026-01-07', { 1: 2, 2: 2, 3: 2 }));
      expect(even.fullDaysRange.min).toBe(even.fullDaysRange.max);
    });

    it('reports each regular weekday with its days left and usual length', () => {
      expect(at50(10, 10).weekdayLoad).toEqual([
        { weekday: 1, daysLeft: 1, periods: 1 },
        { weekday: 2, daysLeft: 1, periods: 3 },
        { weekday: 3, daysLeft: 1, periods: 2 },
      ]);
    });
  });
});

describe('planned bunks', () => {
  /** The same periods, with the ones `pick` chooses planned as bunks. */
  const plan = (future: DatedPeriod[], pick: (period: DatedPeriod, index: number) => boolean) =>
    future.map((period, index) => (pick(period, index) ? { ...period, plannedBunk: true } : period));
  const monday = (period: DatedPeriod) => period.date === '2026-08-24';

  it('takes planned bunks out of the budget, and finishes in the same place', () => {
    // Budget 11 (see above); three of Monday's five periods are planned.
    const result = run(100, 80, 75, plan(week, (period, index) => index < 3));
    expect(result.plannedBunks).toBe(3);
    expect(result.plannedBunkDays).toBe(1);
    expect(result.planOverBudgetBy).toBe(0);
    expect(result.maximumBunks).toBe(8);
    expect(result.finalPercentageAsPlanned).toBeCloseTo((103 / 126) * 100);
    expect(result.finalPercentageAtMaximumBunks).toBeCloseTo(run(100, 80).finalPercentageAtMaximumBunks);
    // Days off count only what's left: Monday has 2 periods open, the others 6, 5, 5, 5.
    expect(result.fullDaysRange).toEqual({ min: 1, max: 2 });
    // The plan doesn't change how much of the semester is left, or where the student stands today.
    expect(result.regularRemainingPeriods).toBe(26);
    expect(result.currentPercentage).toBeCloseTo(80);
  });

  it('reports a plan that goes over the budget', () => {
    // Monday to Wednesday is 16 periods against a budget of 11.
    const result = run(100, 80, 75, plan(week, (period) => period.date <= '2026-08-26'));
    expect(result.planOverBudgetBy).toBe(5);
    expect(result.maximumBunks).toBe(0);
    expect(result.finalPercentageAsPlanned).toBeCloseTo((90 / 126) * 100);
    expect(result.finalPercentageAsPlanned).toBeLessThan(75);
    // At 80% today there is nothing to get back to: the over-budget plan is the warning.
    expect(result.recoveryTo75.periodsRequired).toBe(0);
  });

  it('ignores a plan on an exam day', () => {
    const exams: ExamPeriod[] = [{ name: 'Mid', start: '2026-08-28', end: '2026-08-28', periodsPerDay: 4 }];
    const result = run(100, 80, 75, plan(week, (period) => period.date === '2026-08-28'), exams);
    expect(result.plannedBunks).toBe(0);
    expect(result.maximumBunks).toBe(run(100, 80, 75, week, exams).maximumBunks);
  });

  it('makes the recovery run longer, and keeps it off the planned periods', () => {
    // Without a plan: 20 periods, Monday to Thursday.
    expect(run(100, 70).recoveryTo75).toMatchObject({ periodsRequired: 20, minimumCollegeDays: 4, completesOn: '2026-08-27' });
    // One planned bunk is one more period held: 23 to make up, and Monday has 4 left to give.
    const result = run(100, 70, 75, plan(week, (period, index) => monday(period) && index === 0));
    expect(result.recoveryTo75).toMatchObject({ periodsRequired: 23, reachable: true, minimumCollegeDays: 5, completesOn: '2026-08-28' });
    expect(result.recoveryTo75.bestAchievablePercentage).toBeCloseTo((95 / 126) * 100);
    expect(result.planOverBudgetBy).toBe(0);
  });

  it('does not blame the plan when the target is out of reach anyway', () => {
    const result = run(100, 50, 75, plan(week, monday));
    expect(result.recoveryTo75.reachable).toBe(false);
    expect(result.planOverBudgetBy).toBe(0);
    expect(result.maximumBunks).toBe(0);
  });
});
