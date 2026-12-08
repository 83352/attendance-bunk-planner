import { dateInRange } from '../schedule/calendar';
import type { DatedPeriod, Weekday } from '../schedule/types';
import type { AttendanceResult, CalculationRequest, RecoveryResult } from './types';

const EPSILON = 1e-10;

function finalPercentageWithBunks(attended: number, held: number, future: number, bunks: number): number {
  const total = held + future;
  return total === 0 ? 0 : ((attended + future - bunks) / total) * 100;
}

/**
 * The run of attended periods that gets back to `targetPercentage`. Planned bunks count as held and
 * missed, so the run makes up for them too and the target holds through them; `openPeriods` (every
 * period left except the planned bunks) is what the run can be made of.
 */
function recoveryFor(targetPercentage: number, attended: number, held: number, plannedBunks: number, openPeriods: DatedPeriod[]): RecoveryResult {
  const target = targetPercentage / 100;
  const heldWithPlan = held + plannedBunks;
  const bestAchievable = heldWithPlan + openPeriods.length === 0
    ? 0
    : ((attended + openPeriods.length) / (heldWithPlan + openPeriods.length)) * 100;

  // At the target now, there's nothing to get back to. (A plan that would finish below it is planOverBudgetBy's to report.)
  if (held > 0 && attended / held >= target - EPSILON) {
    return { targetPercentage, periodsRequired: 0, reachable: true, minimumCollegeDays: 0, completesOn: null, bestAchievablePercentage: bestAchievable };
  }

  if (target >= 1 - EPSILON) {
    const reachable = attended >= heldWithPlan - EPSILON;
    return {
      targetPercentage,
      periodsRequired: reachable ? 0 : null,
      reachable,
      minimumCollegeDays: reachable ? 0 : null,
      completesOn: null,
      bestAchievablePercentage: bestAchievable,
    };
  }

  const required = Math.max(0, Math.ceil((target * heldWithPlan - attended) / (1 - target) - EPSILON));
  const reachable = required <= openPeriods.length;
  let minimumCollegeDays: number | null = reachable ? 0 : null;
  let completesOn: string | null = null;
  if (reachable && required > 0) {
    const periodsByDate = new Map<string, number>();
    for (const period of openPeriods) periodsByDate.set(period.date, (periodsByDate.get(period.date) ?? 0) + 1);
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

  // Planned bunks are spent already: the budget, the days off and the weeks are what's left after them.
  // A plan on an exam period is ignored, since it can't be bunked.
  const plannedPeriods = regularFuturePeriods.filter((period) => period.plannedBunk);
  const plannedBunks = plannedPeriods.length;
  const openRegularPeriods = regularFuturePeriods.filter((period) => !period.plannedBunk);
  const openPeriods = futurePeriods.filter((period) => !period.plannedBunk || isExamDay(period.date));

  const target = targetPercentage / 100;
  // Every regular period from tomorrow on that can be missed and still finish at the target, plans
  // included; negative when even attending all of them falls short.
  const budget = Math.min(
    regularFuturePeriods.length,
    Math.floor(attendedPeriods + remainingPeriods - target * (heldPeriods + remainingPeriods) + EPSILON),
  );
  const maximumBunks = Math.max(0, budget - plannedBunks);

  const teachingWeeks = new Set(openRegularPeriods.map((period) => weekOf(period.date))).size;

  return {
    targetPercentage,
    currentPercentage: heldPeriods === 0 ? 0 : (attendedPeriods / heldPeriods) * 100,
    heldPeriods,
    attendedPeriods,
    remainingPeriods,
    regularRemainingPeriods: regularFuturePeriods.length,
    examPeriodsRemaining: remainingPeriods - regularFuturePeriods.length,
    plannedBunks,
    plannedBunkDays: new Set(plannedPeriods.map((period) => period.date)).size,
    // Only when the plan is what puts the target out of reach.
    planOverBudgetBy: budget >= 0 ? Math.max(0, plannedBunks - budget) : 0,
    finalPercentageAsPlanned: finalPercentageWithBunks(attendedPeriods, heldPeriods, remainingPeriods, plannedBunks),
    maximumBunks,
    finalPercentageAtMaximumBunks: finalPercentageWithBunks(attendedPeriods, heldPeriods, remainingPeriods, plannedBunks + maximumBunks),
    fullDaysRange: {
      min: fullDaysWithinBudget(openRegularPeriods, maximumBunks, 'heaviest-first'),
      max: fullDaysWithinBudget(openRegularPeriods, maximumBunks, 'lightest-first'),
    },
    weekdayLoad: weekdayLoad(openRegularPeriods),
    periodsPerWeek: teachingWeeks === 0 ? 0 : maximumBunks / teachingWeeks,
    teachingWeeks,
    recoveryTo75: recoveryFor(75, attendedPeriods, heldPeriods, plannedBunks, openPeriods),
    recoveryToTarget: recoveryFor(targetPercentage, attendedPeriods, heldPeriods, plannedBunks, openPeriods),
  };
}
