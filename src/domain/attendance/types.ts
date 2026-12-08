import type { DatedPeriod, ExamPeriod, Weekday } from '../schedule/types';

export type RecoveryResult = {
  targetPercentage: number;
  /** Periods that must be attended to reach the target; null when unreachable. */
  periodsRequired: number | null;
  reachable: boolean;
  minimumCollegeDays: number | null;
  /** The date (YYYY-MM-DD) of the last class of the run you'd need to attend; null when nothing is needed or it is unreachable. */
  completesOn: string | null;
  bestAchievablePercentage: number;
};

/**
 * A period still to come. `plannedBunk`: the student has planned to skip it, from the calendar.
 * Ignored on an exam day, where nothing can be bunked.
 */
export type FuturePeriod = DatedPeriod & { plannedBunk?: boolean };

export type CalculationRequest = {
  targetPercentage: number;
  /** Periods held so far, from the portal plus the student's answers for periods it hasn't marked. */
  held: number;
  /** Periods attended so far, counted the same way. */
  attended: number;
  /** Every period still to come (today excluded), one entry per period, planned bunks flagged. */
  futurePeriods: FuturePeriod[];
  /** Exam ranges. Exam periods count toward the percentage but can't be bunked. */
  exams: ExamPeriod[];
};

export type AttendanceResult = {
  targetPercentage: number;
  /** attended / held, as a percentage. */
  currentPercentage: number;
  heldPeriods: number;
  attendedPeriods: number;
  /** Every period still to come, exam periods included. */
  remainingPeriods: number;
  /** Periods still to come that are not exam periods: the only ones a student can bunk. */
  regularRemainingPeriods: number;
  /** Future periods that fall in an exam range; they still count toward the percentage maths. */
  examPeriodsRemaining: number;
  /** Regular periods the student has planned to bunk. They are already taken out of maximumBunks. */
  plannedBunks: number;
  /** How many days those planned bunks fall on. */
  plannedBunkDays: number;
  /**
   * Planned bunks beyond what the budget allows: following the plan finishes below the target.
   * 0 within the budget, and when the target is out of reach even attending everything.
   */
  planOverBudgetBy: number;
  /** Where the student finishes attending every period left except the planned bunks. */
  finalPercentageAsPlanned: number;
  /** Regular periods that can be bunked, on top of any planned ones, while still finishing at the target. */
  maximumBunks: number;
  /** The finish after the planned bunks and maximumBunks more. */
  finalPercentageAtMaximumBunks: number;
  /**
   * How many whole regular days the bunk budget can cover, among the periods not
   * already planned: `min` when the heaviest days are skipped first (the safe
   * floor), `max` when the lightest days are skipped first.
   */
  fullDaysRange: { min: number; max: number };
  /** Regular days still to come per weekday and their usual length, to explain the range in the student's own timetable terms. */
  weekdayLoad: { weekday: Weekday; daysLeft: number; periods: number }[];
  periodsPerWeek: number;
  /** The teaching weeks (weeks with a regular period left that isn't a planned bunk) that periodsPerWeek is averaged over. */
  teachingWeeks: number;
  /** Planned bunks count as missed: the run of attended periods makes up for them too, and never includes them. */
  recoveryTo75: RecoveryResult;
  recoveryToTarget: RecoveryResult;
};
