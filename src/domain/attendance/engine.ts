import { dateInRange } from '../schedule/calendar';
import type { DatedPeriod, Weekday } from '../schedule/types';
import type { AttendanceResult, CalculationRequest, RecoveryResult } from './types';

const EPSILON = 1e-10;

function finalPercentageWithBunks(attended: number, held: number, future: number, bunks: number): number {
  const total = held + future;
  return total === 0 ? 0 : ((attended + future - bunks) / total) * 100;
}

function recoveryFor(targetPercentage: number, attended: number, held: number, futurePeriods: DatedPeriod[]): RecoveryResult {
  const target = targetPercentage / 100;
  const bestAchievable = held + futurePeriods.length === 0
    ? 0
    : ((attended + futurePeriods.length) / (held + futurePeriods.length)) * 100;

  if (held > 0 && attended / held >= target - EPSILON) {
    return { targetPercentage, periodsRequired: 0, reachable: true, minimumCollegeDays: 0, completesOn: null, bestAchievablePercentage: bestAchievable };
  }

  if (target >= 1 - EPSILON) {
    const reachable = attended >= held - EPSILON;
    return {
      targetPercentage,
      periodsRequired: reachable ? 0 : null,
      reachable,
      minimumCollegeDays: reachable ? 0 : null,
      completesOn: null,
      bestAchievablePercentage: bestAchievable,
    };
  }

  const required = Math.max(0, Math.ceil((target * held - attended) / (1 - target) - EPSILON));
  const reachable = required <= futurePeriods.length;
  let minimumCollegeDays: number | null = reachable ? 0 : null;
  let completesOn: string | null = null;
  if (reachable && required > 0) {
    const periodsByDate = new Map<string, number>();
    for (const period of futurePeriods) periodsByDate.set(period.date, (periodsByDate.get(period.date) ?? 0) + 1);
    let periodsSeen = 0;
    let collegeDays = 0;
    for (const date of [...periodsByDate.keys()].sort()) {
      periodsSeen += periodsByDate.get(date) ?? 0;
      collegeDays += 1;
      if (periodsSeen >= required) {
        completesOn = date;
        break;
      }
    }
    minimumCollegeDays = collegeDays;
  }

  return { targetPercentage, periodsRequired: required, reachable, minimumCollegeDays, completesOn, bestAchievablePercentage: bestAchievable };
}

/**
 * How many whole college days `budget` periods covers. A day counts only if all
 * of its periods fit.
 *
 * `heaviest-first` is the safe floor: the n it returns is the largest n whose n
 * longest days still fit, so skipping any n days in any combination stays inside
 * the budget. Counting in calendar order instead would report a larger number
 * that only survives if days are skipped roughly in order -- a student who
 * skipped only their longest day each week would run past the budget while the
 * screen still said they were fine. This is a debarment calculator, so the
 * headline reports the floor. `lightest-first` is the other end of the range:
 * what the budget stretches to if only the shortest days are skipped.
 */
function fullDaysWithinBudget(futurePeriods: DatedPeriod[], budget: number, order: 'heaviest-first' | 'lightest-first'): number {
  if (budget <= 0) return 0;
  const periodsByDate = new Map<string, number>();
  for (const period of futurePeriods) periodsByDate.set(period.date, (periodsByDate.get(period.date) ?? 0) + 1);

  const lengths = [...periodsByDate.values()].sort((a, b) => (order === 'heaviest-first' ? b - a : a - b));
  let spent = 0;
  let days = 0;
  for (const periodsThatDay of lengths) {
    if (spent + periodsThatDay > budget) break;
    spent += periodsThatDay;
    days += 1;
  }
  return days;
}

/** Remaining regular days grouped by weekday, with each weekday's most common length. */
function weekdayLoad(futurePeriods: DatedPeriod[]): { weekday: Weekday; daysLeft: number; periods: number }[] {
  const perDate = new Map<string, { weekday: Weekday; count: number }>();
  for (const period of futurePeriods) {
    const entry = perDate.get(period.date) ?? { weekday: period.weekday, count: 0 };
    entry.count += 1;
    perDate.set(period.date, entry);
  }
  const byWeekday = new Map<Weekday, number[]>();
  for (const { weekday, count } of perDate.values()) byWeekday.set(weekday, [...(byWeekday.get(weekday) ?? []), count]);

  return [...byWeekday.entries()]
    .map(([weekday, counts]) => {
      const frequency = new Map<number, number>();
      for (const count of counts) frequency.set(count, (frequency.get(count) ?? 0) + 1);
      // Most common length; the longer one wins a tie so the explanation is not understated.
      const [periods] = [...frequency.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
      return { weekday, daysLeft: counts.length, periods };
    })
    .sort((a, b) => a.weekday - b.weekday);
}

/** The Monday (YYYY-MM-DD) of the week `date` falls in. */
function weekOf(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

export function calculateAttendance(request: CalculationRequest): AttendanceResult {
  const { targetPercentage, futurePeriods, exams } = request;
  if (!Number.isFinite(targetPercentage) || targetPercentage < 0 || targetPercentage > 100) {
    throw new RangeError('Target attendance must be between 0 and 100.');
  }
  if (!Number.isFinite(request.held) || !Number.isFinite(request.attended)) {
    throw new RangeError('Held and attended periods must be numbers.');
  }
  // Never trust the counts to be consistent: attended can't be negative or exceed held.
  const heldPeriods = Math.max(0, request.held);
  const attendedPeriods = Math.max(0, Math.min(request.attended, heldPeriods));
  const remainingPeriods = futurePeriods.length;

  // Exam periods are compulsory: they count toward the percentage (assumed
  // attended), but they can't be bunked, never count as a "day you can miss"
  // and never make a week a teaching week.
  const isExamDay = (date: string) => exams.some((exam) => dateInRange(date, exam.start, exam.end));
  const regularFuturePeriods = futurePeriods.filter((period) => !isExamDay(period.date));

  const target = targetPercentage / 100;
  const maximumBunks = Math.max(
    0,
    Math.min(
      regularFuturePeriods.length,
      Math.floor(attendedPeriods + remainingPeriods - target * (heldPeriods + remainingPeriods) + EPSILON),
    ),
  );

  const teachingWeeks = new Set(regularFuturePeriods.map((period) => weekOf(period.date))).size;

  return {
    targetPercentage,
    currentPercentage: heldPeriods === 0 ? 0 : (attendedPeriods / heldPeriods) * 100,
    heldPeriods,
    attendedPeriods,
    remainingPeriods,
    regularRemainingPeriods: regularFuturePeriods.length,
    examPeriodsRemaining: remainingPeriods - regularFuturePeriods.length,
    maximumBunks,
    finalPercentageAtMaximumBunks: finalPercentageWithBunks(attendedPeriods, heldPeriods, remainingPeriods, maximumBunks),
    fullDaysRange: {
      min: fullDaysWithinBudget(regularFuturePeriods, maximumBunks, 'heaviest-first'),
      max: fullDaysWithinBudget(regularFuturePeriods, maximumBunks, 'lightest-first'),
    },
    weekdayLoad: weekdayLoad(regularFuturePeriods),
    periodsPerWeek: teachingWeeks === 0 ? 0 : maximumBunks / teachingWeeks,
    teachingWeeks,
    recoveryTo75: recoveryFor(75, attendedPeriods, heldPeriods, futurePeriods),
    recoveryToTarget: recoveryFor(targetPercentage, attendedPeriods, heldPeriods, futurePeriods),
  };
}
