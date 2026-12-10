import type { PortalSyncState } from '@/app/portal-sync/actions';
import type { SubjectsPhase } from '@/app/portal-sync/SubjectsCard';
import { currentIstDate, datesBetween } from '@/domain/schedule/calendar';
import type { CalendarOverrides } from '@/lib/portal/calendar-overrides';
import type { PortalSubjectAttendance, PortalTimetableSession } from '@/lib/portal/campx-client';
import { answerKey, type Answer } from '@/lib/portal/saved-answers';
import { rollTag, serializePlan, type Plan } from '@/lib/portal/plans';
import type { InstallPlatform } from '@/lib/install-prompt';

/**
 * A made-up Sem 4 student for the dev states page, built around today's real date
 * (the page's clock runs on real time once it loads, so fixed dates would go stale).
 */

type Subject = { name: string; code: string; faculty: string; group?: string };
const SUBJECTS = {
  daa: { name: 'Design and Analysis of Algorithms', code: 'CS401', faculty: 'Dr. K. Srinivas' },
  os: { name: 'Operating Systems', code: 'CS402', faculty: 'Mrs. P. Lavanya' },
  dbms: { name: 'Database Management Systems', code: 'CS403', faculty: 'Mr. R. Naveen' },
  cn: { name: 'Computer Networks', code: 'CS404', faculty: 'Dr. S. Madhavi' },
  ps: { name: 'Probability and Statistics', code: 'MA401', faculty: 'Dr. V. Ramana' },
  se: { name: 'Software Engineering', code: 'CS405', faculty: 'Mrs. G. Sravani' },
  osLab: { name: 'Operating Systems Lab', code: 'CS451', faculty: 'Mrs. P. Lavanya', group: 'Batch B' },
  dbmsLab: { name: 'Database Management Systems Lab', code: 'CS452', faculty: 'Mr. R. Naveen', group: 'Batch B' },
} satisfies Record<string, Subject>;
type Key = keyof typeof SUBJECTS;

const PERIOD_TIMES: [string, string][] = [
  ['09:30:00', '10:20:00'], ['10:20:00', '11:10:00'], ['11:10:00', '12:00:00'], ['12:00:00', '12:50:00'],
  ['13:40:00', '14:30:00'], ['14:30:00', '15:20:00'], ['15:20:00', '16:10:00'],
];

/** Monday to Friday: [subject, first period, how many periods]. */
const WEEK: Record<number, [Key, number, number][]> = {
  1: [['daa', 1, 1], ['os', 2, 1], ['dbms', 3, 1], ['cn', 4, 1], ['osLab', 5, 3]],
  2: [['cn', 1, 1], ['daa', 2, 1], ['ps', 3, 1], ['se', 4, 1], ['dbmsLab', 5, 3]],
  3: [['os', 1, 1], ['dbms', 2, 1], ['daa', 3, 2], ['ps', 5, 1], ['se', 6, 1], ['cn', 7, 1]],
  4: [['ps', 1, 1], ['se', 2, 1], ['cn', 3, 1], ['os', 4, 1], ['daa', 5, 1], ['dbms', 6, 2]],
  5: [['dbms', 1, 1], ['ps', 2, 1], ['os', 3, 1], ['daa', 4, 1], ['cn', 5, 1], ['se', 6, 2]],
};
const DAY_NAMES = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

const addDays = (iso: string, days: number) => {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
/** The first date on or after `iso` that falls on `day` (0 = Sunday). */
const nextWeekday = (iso: string, day: number) => addDays(iso, (day - weekday(iso) + 7) % 7);
/** The last date strictly before `iso` that falls on `day`. */
const previousWeekday = (iso: string, day: number) => addDays(iso, -(((weekday(iso) - day + 7) % 7) || 7));
const round2 = (value: number) => Math.round(value * 100) / 100;

/** How a student skips: `absent` share of days missed whole, `afternoon` share where the last periods are bunked. */
type Habits = { absent: number; afternoon: number };

/** The made-up student's roll number. */
const ROLL_NUMBER = '24261A05A1';

export const SCENARIOS = {
  signin: 'Sign in',
  'signin-error': 'Sign in, wrong password',
  'signin-notice': 'Sign in, just logged out',
  resuming: 'Signing back in',
  budget: 'Result: safe (lime)',
  careful: 'Result: careful (yellow)',
  recovery: 'Result: get back to 75% (orange)',
  unreachable: 'Result: best you can finish (red)',
  planned: 'Result with planned bunks',
  'over-planned': 'Result: plan over budget (red)',
  'plan-dip': 'Result with a plan that dips under 75%',
  'plan-under': 'Result under 75%, with a plan',
  'plan-gone': 'Result with a plan, part of it off the timetable',
  locked: 'Questions open, result locked',
  answered: 'Questions answered',
  'no-overrides': 'Result without calendar patches',
  'subjects-loading': 'Subjects: loading',
  'subjects-waiting': 'Subjects: CampX is slow',
  'subjects-ready': 'Subjects: loaded',
  'subjects-slow': 'Subjects: CampX timed out',
  'subjects-error': 'Subjects: failed',
  'subjects-stale': 'Subjects: page from before a deploy',
  'subjects-unavailable': 'Subjects: sign-in not kept',
  maintenance: 'Maintenance notice',
  'install-android': 'Install overlay (Android, Install button)',
  'install-android-steps': 'Install overlay (Android, menu steps)',
  'install-ios': 'Install overlay (iPhone)',
  'install-footer': 'Footer "Add to home screen" link (add &install=android or ios)',
  error: 'Error page',
  'not-found': '404 page',
  loading: 'Loading skeleton',
  'semester-waiting': 'New semester, no timetable yet',
  'semester-started': 'New semester, classes listed, nothing marked',
  'semester-over': 'Semester over',
} as const;
export type Scenario = keyof typeof SCENARIOS;

/** The planner screen's states: each a scenario above, opened with `&view=plan`. */
export const PLANNER_STATES: [Scenario, string][] = [
  ['budget', 'No plan yet'],
  ['planned', 'A plan with bunks left'],
  ['plan-dip', 'A plan that dips under 75% on the way'],
  ['plan-under', 'Under 75% now, with a plan'],
  ['plan-gone', 'Planned classes no longer on the timetable'],
  ['over-planned', 'Plan over budget (red dot)'],
  ['unreachable', '75% out of reach'],
  ['locked', 'Questions still open'],
];

const CAREFUL: Habits = { absent: 0.16, afternoon: 0.25 };
const RECOVERY: Habits = { absent: 0.27, afternoon: 0.3 };
const HABITS: Partial<Record<Scenario, Habits>> = {
  careful: CAREFUL,
  recovery: RECOVERY,
  unreachable: { absent: 0.46, afternoon: 0.3 },
  'plan-under': RECOVERY,
};

export type ScenarioData = {
  state: PortalSyncState;
  /** Answers to put in localStorage first (`null` clears them). Undefined leaves them alone. */
  answers?: Record<string, Answer> | null;
  /** A saved plan, as plans.ts serializes it, to put in localStorage the same way. */
  plans?: string | null;
  subjects?: { phase: SubjectsPhase; available: boolean; subjects: PortalSubjectAttendance[] };
  install?: InstallPlatform | 'android-steps';
};

/** Builds the student for a scenario. Reads the clock here, outside render. */
export function buildScenario(scenario: Scenario): ScenarioData {
  if (scenario === 'signin') return { state: { status: 'idle' } };
  if (scenario === 'signin-error') return { state: { status: 'error', message: 'Wrong roll number or password.' } };
  if (scenario === 'signin-notice') return { state: { status: 'idle', notice: 'You’re logged out. Your saved answers were cleared from this device.' } };
  // The footer link needs a phone's user agent; startInstallWatch takes `install=android|ios` from the address in development.
  if (scenario === 'install-footer') return { state: { status: 'idle' } };
  if (scenario === 'maintenance') return { state: { status: 'maintenance' } };

  const now = Date.now();
  const today = currentIstDate(new Date(now));
  const unmarked = scenario === 'locked' || scenario === 'answered';
  const habits = HABITS[scenario] ?? { absent: 0.09, afternoon: 0.2 };

  // A semester that starts next week (nothing marked yet), one that ended last week, or one under way.
  const fresh = scenario === 'semester-waiting' || scenario === 'semester-started';
  const over = scenario === 'semester-over';
  const semStart = fresh ? nextWeekday(addDays(today, 1), 1) : nextWeekday(addDays(today, over ? -124 : -74), 1);
  const semEnd = fresh ? addDays(semStart, 117) : over ? addDays(today, -4) : addDays(today, 50);
  const mid1 = nextWeekday(addDays(semStart, fresh ? 56 : 35), 1);
  const mid2 = fresh ? addDays(mid1, 63) : over ? nextWeekday(addDays(semEnd, -12), 1) : nextWeekday(addDays(today, 19), 1);
  const pastHoliday = nextWeekday(addDays(today, -17), 3);
  const futureHoliday = nextWeekday(addDays(today, 9), 5);
  const overrides: CalendarOverrides = {
    start: semStart,
    holidays: [
      { name: 'Diwali', start: pastHoliday, end: pastHoliday },
      { name: 'College Day', start: futureHoliday, end: futureHoliday },
    ],
    specialSaturdays: fresh || over ? [] : [
      { date: nextWeekday(addDays(today, 3), 6), copiedWeekday: 3 },
      ...(unmarked ? [{ date: previousWeekday(today, 6), copiedWeekday: 1 as const }] : []),
    ],
    exams: [
      { name: 'Mid 1', start: mid1, end: addDays(mid1, 5), periodsPerDay: 2 },
      { name: 'Mid 2', start: mid2, end: addDays(mid2, 5), periodsPerDay: 2 },
    ],
    ignoredSessions: [],
  };
  const isOff = (date: string) =>
    overrides.holidays.some((h) => date >= h.start && date <= h.end) || overrides.exams.some((e) => date >= e.start && date <= e.end);

  const timetable: PortalTimetableSession[] = [];
  let dayIndex = 0;
  for (const date of datesBetween(semStart, semEnd)) {
    const day = weekday(date);
    const slots = WEEK[day];
    if (!slots || isOff(date) || scenario === 'semester-waiting') continue;
    const graded = date <= today;
    // A low-discrepancy walk, so every scenario's habits come out close to their stated shares.
    const roll = (dayIndex++ * 0.6180339887) % 1;
    const missedWholeDay = roll < habits.absent;
    const bunkedAfternoon = !missedWholeDay && roll < habits.absent + habits.afternoon;
    for (const [key, first, length] of slots) {
      const subject: Subject = SUBJECTS[key];
      const periods = Array.from({ length }, (_, index) => first + index);
      const attended = graded ? !(missedWholeDay || (bunkedAfternoon && first >= 5)) : null;
      timetable.push({
        date,
        day: DAY_NAMES[day],
        fromTime: PERIOD_TIMES[first - 1][0],
        toTime: PERIOD_TIMES[first + length - 2][1],
        periods,
        subjectName: subject.name,
        subjectCode: subject.code,
        facultyNames: [subject.faculty],
        groupName: subject.group ?? null,
        // One class that didn't happen, last week.
        isSuspended: graded && date === previousWeekday(today, 4) && first === 1,
        completed: graded,
        attended,
      });
    }
  }
  // The portal hasn't marked the last class day's afternoon yet.
  if (unmarked) {
    const lastDay = [...new Set(timetable.filter((s) => s.date < today).map((s) => s.date))].at(-1);
    for (const session of timetable) {
      if (session.date === lastDay && session.periods[0] >= 5) session.attended = null;
    }
  }

  const graded = timetable.filter((s) => s.attended !== null && !s.isSuspended);
  const held = graded.reduce((sum, s) => sum + s.periods.length, 0);
  const present = graded.filter((s) => s.attended).reduce((sum, s) => sum + s.periods.length, 0);

  const bySubject = new Map<string, { held: number; present: number }>();
  for (const s of graded) {
    const entry = bySubject.get(s.subjectName) ?? { held: 0, present: 0 };
    entry.held += s.periods.length;
    if (s.attended) entry.present += s.periods.length;
    bySubject.set(s.subjectName, entry);
  }
  const subjects: PortalSubjectAttendance[] = [...bySubject].map(([subjectName, counts]) => ({
    subjectName,
    numberOfClasses: counts.held,
    present: counts.present,
    absent: counts.held - counts.present,
    percentage: round2((counts.present / counts.held) * 100),
  }));

  const state: PortalSyncState = {
    status: 'success',
    data: {
      currentSemNo: 4,
      primaryAttendance: { numberOfClasses: held, present, absent: held - present, totalSessionsIncludingActivity: held, percentage: held === 0 ? 0 : round2((present / held) * 100) },
      timetable,
      callTimings: [{ label: 'semester', status: 200, ms: 0 }, { label: 'attendance', status: 200, ms: 912 }, { label: 'timetable', status: 200, ms: 1480 }],
      fetchedAt: now - 2 * 60_000,
    },
    overrides: scenario === 'no-overrides' ? null : overrides,
    rollNumber: ROLL_NUMBER,
    kept: scenario !== 'subjects-unavailable',
    serverNow: now,
  };

  const data: ScenarioData = { state };
  if (unmarked) {
    // Answers are keyed by session; find the ones the page will ask about.
    // The working Saturday copies a Monday, so it asks about Monday's classes.
    const saturday = previousWeekday(today, 6);
    const asked = [
      ...timetable.filter((s) => s.attended === null && s.date < today),
      ...WEEK[1].map(([key, first]) => ({ date: saturday, fromTime: PERIOD_TIMES[first - 1][0], subjectName: SUBJECTS[key].name })),
    ];
    data.answers = scenario === 'answered'
      ? Object.fromEntries(asked.map((s, index) => [answerKey(s), index % 3 === 2 ? 'bunked' : 'attended']))
      : null;
  }
  if (scenario.startsWith('subjects-')) {
    const phase = scenario.slice('subjects-'.length);
    data.subjects = {
      phase: phase === 'unavailable' ? 'idle' : (phase as SubjectsPhase),
      available: phase !== 'unavailable',
      subjects: subjects.sort((a, b) => a.percentage - b.percentage),
    };
  }
  if (scenario === 'install-android') data.install = 'android';
  if (scenario === 'install-android-steps') data.install = 'android-steps';
  if (scenario === 'install-ios') data.install = 'ios';
  // Planned bunks: a whole day and two classes of another; the next four weeks, far over any budget; the next
  // week and a half, within budget but dipping under 75% before the rest of term pulls it back;
  // one day while under 75%.
  const ahead = timetable.filter((s) => s.date > today && !s.isSuspended && !isOff(s.date));
  const daysAhead = [...new Set(ahead.map((s) => s.date))].sort();
  const plans: Partial<Record<Scenario, Plan>> = {
    planned: { away: [], classes: [...ahead.filter((s) => s.date === daysAhead[1]), ...ahead.filter((s) => s.date === daysAhead[3]).slice(0, 2)].map(answerKey), except: [] },
    'over-planned': { away: [{ from: addDays(today, 1), to: addDays(today, 28) }], classes: [], except: [] },
    'plan-dip': { away: [{ from: addDays(today, 1), to: addDays(today, 12) }], classes: [], except: [] },
    'plan-under': { away: [], classes: ahead.filter((s) => s.date === daysAhead[2]).map(answerKey), except: [] },
    // A day planned whole, and two classes on a later day that the timetable no longer lists (a special Saturday
    // CampX listed differently from the one dontbunk filled in).
    'plan-gone': { away: [], classes: [...ahead.filter((s) => s.date === daysAhead[1]).map(answerKey), `${daysAhead[4]}|08:00|Extra class`, `${daysAhead[4]}|09:00|Extra class`], except: [] },
  };
  const plan = plans[scenario];
  data.plans = plan ? serializePlan(plan, rollTag(ROLL_NUMBER)) : null;
  return data;
}
