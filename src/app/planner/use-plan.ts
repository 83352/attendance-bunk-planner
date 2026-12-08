'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { calculateAttendance } from '@/domain/attendance/engine';
import { lowestPoint, type LowestPoint } from '@/domain/attendance/lowest-point';
import type { AttendanceResult } from '@/domain/attendance/types';
import { currentIstDate } from '@/domain/schedule/calendar';
import type { CalendarOverrides } from '@/lib/portal/calendar-overrides';
import type { PortalSyncResult, PortalTimetableSession } from '@/lib/portal/campx-client';
import { semesterBounds } from '@/lib/portal/month-data';
import { parsePlan, planCoverage, rollTag, serializePlan, type Plan, type PlanCoverage } from '@/lib/portal/plans';
import { answerKey, readRawPlans, subscribeSaved, writeRawPlans } from '@/lib/portal/saved-answers';
import { buildCalculationInput, examsFor, plannableSessions, type PastOverrides } from '@/lib/portal/to-calculation-input';

export type PlanState = {
  plan: Plan;
  /** Classes after today that can be planned (not suspended, not on an exam day). */
  plannable: PortalTimetableSession[];
  plannableKeys: ReadonlySet<string>;
  coverage: PlanCoverage;
  /** The result with the plan counted, and its lowest running percentage. Null while questions are open. */
  withPlan: AttendanceResult | null;
  lowest: LowestPoint | null;
  semesterEnd: string | null;
  /** Saves the plan (to this device only); every reader of it updates. */
  update: (next: Plan) => void;
};

/**
 * The saved plan and what it does. Read from localStorage (useSyncExternalStore, so the server's snapshot is
 * "no plan"); tied to the roll number, so a plan never carries over to someone else signing in on the device.
 * The main page's result never uses it: the planner is the only place a plan counts.
 */
export function usePlan({ data, overrides, patched, now, pastOverrides, rollNumber, target }: {
  data: PortalSyncResult;
  overrides: CalendarOverrides | null;
  /** The timetable with the calendar overrides applied (patchedTimetable). */
  patched: PortalTimetableSession[];
  now: Date;
  /** The student's answers about unmarked past periods; null while some are still open. */
  pastOverrides: PastOverrides | null;
  rollNumber: string | null;
  target: number;
}): PlanState {
  const todayIso = currentIstDate(now);
  const raw = useSyncExternalStore(subscribeSaved, readRawPlans, () => null);
  const roll = rollNumber ? rollTag(rollNumber) : null;
  const plan = useMemo(() => parsePlan(raw, todayIso, roll), [raw, todayIso, roll]);
  const plannable = useMemo(() => plannableSessions(patched, now, overrides), [patched, now, overrides]);
  const plannableKeys = useMemo(() => new Set(plannable.map(answerKey)), [plannable]);
  const semesterEnd = useMemo(() => semesterBounds(patched, overrides)?.end ?? null, [patched, overrides]);
  // The last day CampX lists classes for: a stretch past it can't be counted yet.
  const lastListed = useMemo(
    () => patched.reduce<string | null>((last, session) => (!session.synthetic && (last === null || session.date > last) ? session.date : last), null),
    [patched],
  );
  const coverage = useMemo(
    () => planCoverage(plannable, plan, { todayIso, exams: examsFor(overrides), lastListed, semesterEnd }),
    [plannable, plan, todayIso, overrides, lastListed, semesterEnd],
  );
  const { withPlan, lowest } = useMemo(() => {
    if (!pastOverrides) return { withPlan: null, lowest: null };
    const request = buildCalculationInput(data, target, pastOverrides, now, overrides, coverage.keys);
    return { withPlan: calculateAttendance(request), lowest: lowestPoint(request) };
  }, [data, target, pastOverrides, now, overrides, coverage.keys]);

  return { plan, plannable, plannableKeys, coverage, withPlan, lowest, semesterEnd, update: (next) => writeRawPlans(serializePlan(next, roll)) };
}
