import { addDays, dateInRange } from '@/domain/schedule/calendar';
import type { ExamPeriod } from '@/domain/schedule/types';
import type { PortalTimetableSession } from './campx-client';
import { answerKey } from './saved-answers';

/** Days away, both ends included (YYYY-MM-DD). */
export type PlanRange = { from: string; to: string };

/**
 * What the student plans to bunk, made in the Planner and kept on their device: stretches of days away,
 * single classes (answerKeys), and classes inside a stretch they'll attend after all.
 */
export type Plan = { away: PlanRange[]; classes: string[]; except: string[] };

export const EMPTY_PLAN: Plan = { away: [], classes: [], except: [] };

export const isEmptyPlan = (plan: Plan) => plan.away.length === 0 && plan.classes.length === 0;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** An answerKey starts with its class's date. */
const keyDate = (key: string) => key.slice(0, 10);

/** A short, stable tag for a roll number, so a plan left on a shared device is only read for its own student. */
export function rollTag(rollNumber: string): string {
  let hash = 5381;
  for (const char of rollNumber.trim().toUpperCase()) hash = ((hash * 33) ^ char.charCodeAt(0)) >>> 0;
  return hash.toString(36);
}

function mergeRanges(ranges: PlanRange[]): PlanRange[] {
  const merged: PlanRange[] = [];
  for (const range of [...ranges].sort((a, b) => a.from.localeCompare(b.from))) {
    const last = merged.at(-1);
    if (last && range.from <= addDays(last.to, 1)) last.to = range.to > last.to ? range.to : last.to;
    else merged.push({ ...range });
  }
  return merged;
}

/**
 * Reads a saved plan. Anything unusable (missing, corrupt, an older format, another student's) reads as no plan.
 * What is over by `todayIso` drops out: a stretch once it has ended, a class once its day has come. A trip in
 * progress stays. A class in both lists is planned.
 */
export function parsePlan(raw: string | null, todayIso: string, roll: string | null): Plan {
  if (!raw) return EMPTY_PLAN;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return EMPTY_PLAN;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return EMPTY_PLAN;
  const value = parsed as Record<string, unknown>;
  if (value.v !== 2 || (roll !== null && value.roll !== roll)) return EMPTY_PLAN;

  const keys = (list: unknown) => (Array.isArray(list) ? list : [])
    .filter((key): key is string => typeof key === 'string' && ISO_DATE.test(keyDate(key)) && keyDate(key) > todayIso);
  const away = (Array.isArray(value.away) ? value.away : []).flatMap((range): PlanRange[] => {
    if (!range || typeof range !== 'object') return [];
    const { from, to } = range as Record<string, unknown>;
    if (typeof from !== 'string' || typeof to !== 'string' || !ISO_DATE.test(from) || !ISO_DATE.test(to)) return [];
    const [start, end] = from <= to ? [from, to] : [to, from];
    return end > todayIso ? [{ from: start, to: end }] : [];
  });
  const classes = [...new Set(keys(value.classes))];
  const planned = new Set(classes);
  return { away: mergeRanges(away), classes, except: [...new Set(keys(value.except))].filter((key) => !planned.has(key)) };
}

/** What parsePlan reads back; null for an empty plan, so nothing is kept. */
export function serializePlan(plan: Plan, roll: string | null): string | null {
  if (isEmptyPlan(plan)) return null;
  return JSON.stringify({ v: 2, ...(roll !== null && { roll }), away: plan.away, classes: plan.classes, except: plan.except });
}

const inAway = (plan: Plan, date: string) => plan.away.some((range) => dateInRange(date, range.from, range.to));

/** Plans single classes as bunks, or takes them off. Inside a stretch away, a class taken off stays as an exception. */
export function setClasses(plan: Plan, sessions: { date: string; key: string }[], planned: boolean): Plan {
  const classes = new Set(plan.classes);
  const except = new Set(plan.except);
  for (const { date, key } of sessions) {
    if (planned) {
      except.delete(key);
      if (!inAway(plan, date)) classes.add(key);
    } else {
      classes.delete(key);
      if (inAway(plan, date)) except.add(key);
    }
  }
  return { away: plan.away, classes: [...classes], except: [...except] };
}

/** Adds a stretch away, joined to any it overlaps or touches. Every class in it is covered, exceptions included. */
export function addAway(plan: Plan, from: string, to: string): Plan {
  const [start, end] = from <= to ? [from, to] : [to, from];
  const inside = (key: string) => !dateInRange(keyDate(key), start, end);
  return { away: mergeRanges([...plan.away, { from: start, to: end }]), classes: plan.classes.filter(inside), except: plan.except.filter(inside) };
}

/** Takes a stretch away off the plan, with its exceptions (they mean nothing without it). */
export function removeAway(plan: Plan, range: PlanRange): Plan {
  return {
    away: plan.away.filter((other) => other.from !== range.from || other.to !== range.to),
    classes: plan.classes,
    except: plan.except.filter((key) => !dateInRange(keyDate(key), range.from, range.to)),
  };
}

/** Takes a whole day off the plan: a stretch away around it splits in two, and its classes come off. */
export function removeDay(plan: Plan, date: string): Plan {
  const away = plan.away.flatMap((range) => {
    if (!dateInRange(date, range.from, range.to)) return [range];
    const parts: PlanRange[] = [];
    if (range.from < date) parts.push({ from: range.from, to: addDays(date, -1) });
    if (range.to > date) parts.push({ from: addDays(date, 1), to: range.to });
    return parts;
  });
  return { away, classes: plan.classes.filter((key) => keyDate(key) !== date), except: plan.except.filter((key) => keyDate(key) !== date) };
}

export type RangeCoverage = PlanRange & {
  /** Periods the stretch takes from the bunk budget. */
  periods: number;
  /** Exams overlapping the stretch, clipped to it: those days can't be bunked and count as attended. */
  exams: { name: string; from: string; to: string }[];
  /** The stretch has begun: today (attendance not final yet) and the days before it aren't counted. */
  includesToday: boolean;
  /** The first day of the stretch the timetable doesn't list yet: those days count once CampX lists them. */
  unlistedFrom: string | null;
};

export type PlanCoverage = {
  /** answerKeys of the classes the plan covers. */
  keys: Set<string>;
  /** Their periods: what the plan takes from the bunk budget. */
  periods: number;
  /** Planned periods by date. */
  byDate: Map<string, number>;
  ranges: RangeCoverage[];
  /** Single classes on the plan that the timetable doesn't list (any more): kept, but not counted. */
  unmatched: number;
};

/**
 * Which classes the plan covers. `plannable` is plannableSessions' list (after today, not suspended, no exam
 * days), so the count matches what calculateAttendance takes off the budget for `keys`.
 */
export function planCoverage(
  plannable: PortalTimetableSession[],
  plan: Plan,
  { todayIso, exams, lastListed, semesterEnd }: { todayIso: string; exams: ExamPeriod[]; lastListed: string | null; semesterEnd: string | null },
): PlanCoverage {
  const classes = new Set(plan.classes);
  const except = new Set(plan.except);
  const keys = new Set<string>();
  const byDate = new Map<string, number>();
  const listed = new Set<string>();
  let periods = 0;
  for (const session of plannable) {
    const key = answerKey(session);
    listed.add(key);
    if (keys.has(key) || except.has(key) || !(classes.has(key) || inAway(plan, session.date))) continue;
    keys.add(key);
    periods += session.periods.length;
    byDate.set(session.date, (byDate.get(session.date) ?? 0) + session.periods.length);
  }

  const ranges = plan.away.map((range): RangeCoverage => {
    let rangePeriods = 0;
    for (const [date, count] of byDate) if (dateInRange(date, range.from, range.to)) rangePeriods += count;
    const overlapping = exams
      .filter((exam) => exam.start <= range.to && exam.end >= range.from)
      .map((exam) => ({ name: exam.name, from: exam.start > range.from ? exam.start : range.from, to: exam.end < range.to ? exam.end : range.to }));
    // Days after the timetable's last listed day, up to the semester's end, are still to come from CampX.
    const firstUnlisted = lastListed === null ? range.from : addDays(lastListed, 1);
    const unlistedFrom = firstUnlisted > range.from ? firstUnlisted : range.from;
    const unlistedTo = semesterEnd !== null && semesterEnd < range.to ? semesterEnd : range.to;
    return {
      ...range,
      periods: rangePeriods,
      exams: overlapping,
      includesToday: range.from <= todayIso,
      unlistedFrom: unlistedFrom <= unlistedTo && unlistedFrom > todayIso ? unlistedFrom : null,
    };
  });

  return { keys, periods, byDate, ranges, unmatched: plan.classes.filter((key) => !listed.has(key)).length };
}
