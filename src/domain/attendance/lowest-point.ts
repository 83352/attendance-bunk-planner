import { dateInRange } from '../schedule/calendar';
import type { CalculationRequest } from './types';

export type LowestPoint = {
  /** The lowest the percentage gets at the end of a class day ahead, and that day (the earliest, on a tie). */
  lowest: { percentage: number; date: string };
  /** Under the target now, before any class ahead. */
  belowNow: boolean;
  /** Runs of class days that end under the target. */
  belowSpans: { from: string; to: string }[];
  /** The first class day that ends back at the target after the last day under it; null if it never dips, or never gets back. */
  backFrom: string | null;
  /** The semester ends under the target. */
  finishesBelow: boolean;
};

/**
 * The percentage day by day from tomorrow, attending every period except the planned bunks (exam
 * periods count as attended; a plan on an exam day is ignored), checked at the end of each class day.
 * The final percentage doesn't depend on when the bunks fall; this is what does: how low it gets on
 * the way. Null when no period is left.
 */
export function lowestPoint(request: CalculationRequest): LowestPoint | null {
  const { targetPercentage, futurePeriods, exams } = request;
  if (futurePeriods.length === 0) return null;
  let held = Math.max(0, request.held);
  let attended = Math.max(0, Math.min(request.attended, held));
  // Exact for whole-number targets: attended / held < target / 100, without dividing.
  const below = () => held > 0 && attended * 100 < targetPercentage * held;
  const isExamDay = (date: string) => exams.some((exam) => dateInRange(date, exam.start, exam.end));

  const days = new Map<string, { held: number; attended: number }>();
  for (const period of futurePeriods) {
    const day = days.get(period.date) ?? { held: 0, attended: 0 };
    day.held += 1;
    if (!period.plannedBunk || isExamDay(period.date)) day.attended += 1;
    days.set(period.date, day);
  }

  const belowNow = below();
  let lowest: LowestPoint['lowest'] | null = null;
  const belowSpans: LowestPoint['belowSpans'] = [];
  let wasBelow = belowNow;
  let backFrom: string | null = null;
  for (const date of [...days.keys()].sort()) {
    const day = days.get(date)!;
    held += day.held;
    attended += day.attended;
    const percentage = (attended / held) * 100;
    if (!lowest || percentage < lowest.percentage) lowest = { percentage, date };
    if (below()) {
      if (wasBelow && belowSpans.length > 0) belowSpans[belowSpans.length - 1].to = date;
      else belowSpans.push({ from: date, to: date });
      wasBelow = true;
      backFrom = null;
    } else {
      if (wasBelow) backFrom = date;
      wasBelow = false;
    }
  }
  const finishesBelow = below();
  return { lowest: lowest!, belowNow, belowSpans, backFrom: finishesBelow ? null : backFrom, finishesBelow };
}
