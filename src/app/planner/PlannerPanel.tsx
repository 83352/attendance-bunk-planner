'use client';

import { useEffect, useState, type ReactNode } from 'react';
import type { AttendanceResult } from '@/domain/attendance/types';
import { addDays } from '@/domain/schedule/calendar';
import type { CalendarOverrides } from '@/lib/portal/calendar-overrides';
import type { PortalTimetableSession } from '@/lib/portal/campx-client';
import { formatWeekdayDay } from '@/lib/format-date';
import { addAway, EMPTY_PLAN, isEmptyPlan, removeAway, removeDay, setClasses, type Plan, type PlanRange } from '@/lib/portal/plans';
import { answerKey } from '@/lib/portal/saved-answers';
import { useHydrated } from '@/lib/use-arrived-later';
import { MonthCalendar } from '../MonthCalendar';
import { Phrases } from '../Phrases';
import type { PlanState } from './use-plan';

const periodsLabel = (periods: number) => `${periods} ${periods === 1 ? 'period' : 'periods'}`;
const spanLabel = ({ from, to }: PlanRange) => (from === to ? formatWeekdayDay(from) : `${formatWeekdayDay(from)} – ${formatWeekdayDay(to)}`);

/**
 * The planner screen: the plan bar, the calendar to plan by day, time away, and the plan as a list. Works from
 * the same exact counts as the main result, so it waits until every unmarked past period has an answer.
 */
export function PlannerPanel({ state, planFree, timetable, overrides, todayIso, openQuestions, onToQuestions }: {
  state: PlanState;
  /** The main page's result, without the plan; null while questions are open. */
  planFree: AttendanceResult | null;
  /** The calendar's timetable (patched, with the student's answers shown as marks). */
  timetable: PortalTimetableSession[];
  overrides: CalendarOverrides | null;
  todayIso: string;
  /** Periods still waiting for an answer on the main page. */
  openQuestions: number;
  onToQuestions: () => void;
}) {
  const hydrated = useHydrated();

  // Saved answers are only read once the page is up, so until then open questions may be answered already:
  // a stand-in rather than a gate that flashes away.
  let instead: ReactNode = null;
  if (!hydrated && openQuestions > 0) {
    instead = (
      <div aria-hidden="true" className="grid gap-3.5">
        <div className="border border-dashed border-edge px-4 py-3"><span className="skeleton block h-6 w-40" /><span className="skeleton mt-2.5 block h-3.5 w-64 max-w-full" /></div>
        <div className="slip h-80" />
      </div>
    );
  } else if (!planFree || !state.withPlan) {
    instead = (
      <section className="slip px-4 pt-3.5 pb-4" role="status">
        <h2 className="section-title">{openQuestions > 0 ? `Answer ${openQuestions} ${openQuestions === 1 ? 'question' : 'questions'} first` : 'Answer the questions first'}</h2>
        <p className="mt-1.5 text-small text-muted text-pretty">The planner starts from your exact numbers, so it needs your answers about the periods CampX hasn&rsquo;t marked yet.</p>
        <button type="button" onClick={onToQuestions} className="btn-secondary mt-3">Go to the questions</button>
      </section>
    );
  } else if (state.plannable.length === 0 && isEmptyPlan(state.plan)) {
    instead = (
      <section className="slip px-4 pt-3.5 pb-4" role="status">
        <h2 className="section-title">Nothing left to plan</h2>
        <p className="mt-1.5 text-small text-muted">No classes after today this semester.</p>
      </section>
    );
  }
  if (instead || !planFree || !state.withPlan) return instead;

  const { plan, update } = state;
  const onPlan = (keys: string[], planned: boolean) => update(setClasses(plan, keys.map((key) => ({ date: key.slice(0, 10), key })), planned));
  return (
    // On wide screens: the plan on the left, the calendar beside it (as on the main page).
    <div className="grid gap-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)] lg:grid-rows-[auto_auto_1fr] lg:items-start lg:gap-x-8">
      <PlanBar state={state} planFree={planFree} withPlan={state.withPlan} ready={hydrated} />
      <section aria-label="Plan by day" className="slip px-3 pt-2.5 pb-3.5 phone:px-5 phone:pt-4 phone:pb-5 lg:col-start-2 lg:row-span-full lg:row-start-1">
        <MonthCalendar
          timetable={timetable}
          overrides={overrides}
          todayIso={todayIso}
          plan={{ plannableKeys: state.plannableKeys, plannedKeys: state.coverage.keys, plannedByDate: state.coverage.byDate, onPlan }}
        />
      </section>
      <TimeAway todayIso={todayIso} semesterEnd={state.semesterEnd} onAdd={(from, to) => update(addAway(plan, from, to))} />
      {hydrated && <PlanList state={state} />}
    </div>
  );
}

/**
 * The plan's effect in one place: what's left of the pot, or how far over, and the dip it causes. Never the result
 * card's look. It stays in view while the page scrolls under it.
 */
function PlanBar({ state, planFree, withPlan, ready }: { state: PlanState; planFree: AttendanceResult; withPlan: AttendanceResult; ready: boolean }) {
  const target = planFree.targetPercentage;
  const pot = planFree.maximumBunks;
  const uses = state.coverage.periods;
  const reachable = planFree.recoveryToTarget.reachable;
  const over = withPlan.planOverBudgetBy;
  const asPlanned = `${withPlan.finalPercentageAsPlanned.toFixed(2)}%`;
  const lowest = state.lowest;

  let number: string;
  let label: string;
  let facts: ReactNode[];
  if (!reachable) {
    number = `${planFree.recoveryToTarget.bestAchievablePercentage.toFixed(2)}%`;
    label = 'best finish';
    facts = uses > 0 ? [`${target}% is out of reach`, `this plan lowers your best finish to ${asPlanned}`] : [`${target}% is out of reach this semester`, 'attend every period left'];
  } else if (uses === 0) {
    number = String(pot);
    label = 'you can bunk';
    facts = ['Tap a day below to plan it, or add time away'];
  } else if (over > 0) {
    number = String(over);
    label = 'over';
    facts = [`Plan uses ${uses} of the ${pot} you can bunk`, `you’d finish at ${asPlanned}`];
  } else {
    number = String(withPlan.maximumBunks);
    label = 'left';
    facts = [`Plan uses ${uses} of the ${pot} you can bunk`, `finish at ${asPlanned} attending the rest`];
  }
  const backFrom = lowest?.backFrom ? formatWeekdayDay(lowest.backFrom) : null;
  const warning = !reachable || over > 0 || !lowest ? null
    : lowest.belowNow ? (backFrom ? `You’re under ${target}% now. Attend every class you haven’t planned to bunk: back at ${target}% from ${backFrom}.` : null)
      : !lowest.finishesBelow && lowest.belowSpans.length > 0 ? `Dips to ${lowest.lowest.percentage.toFixed(2)}% on ${formatWeekdayDay(lowest.lowest.date)} · back at ${target}% from ${backFrom}` : null;
  const tone = over > 0 ? 'text-error' : '';

  return (
    <section aria-label="Your plan" aria-live="polite" className={`sticky top-2 z-20 border border-dashed border-edge bg-panel px-4 py-3 shadow-[0_6px_18px_-12px_var(--color-shadow)]`}>
      {ready ? (
        <>
          <p className="flex flex-wrap items-baseline gap-x-2.5">
            <span className="font-mono text-[12px] leading-none font-semibold tracking-[.08em] text-muted">PLAN</span>
            <span className={`font-display text-[30px] leading-none tracking-[-.005em] tabular-nums ${tone}`}>{number}</span>
            <span className={`text-[15px] leading-none font-bold ${tone}`}>{label}</span>
          </p>
          <p className="mt-2 text-small"><Phrases parts={facts} /></p>
          {warning && <p className="mt-1 text-small font-semibold text-amber-ink">{warning}</p>}
        </>
      ) : (
        <div aria-hidden="true" className="grid gap-2.5 py-1"><span className="skeleton block h-6 w-40" /><span className="skeleton block h-3.5 w-64 max-w-full" /></div>
      )}
    </section>
  );
}

/** A trip or a few days off, as a stretch of dates: every class in it is planned, including ones CampX lists later. */
function TimeAway({ todayIso, semesterEnd, onAdd }: { todayIso: string; semesterEnd: string | null; onAdd: (from: string, to: string) => void }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const min = addDays(todayIso, 1);
  const max = semesterEnd ?? undefined;
  const inRange = (date: string) => date >= min && (!max || date <= max);
  const valid = from !== '' && inRange(from) && (to === '' || inRange(to));
  return (
    <form
      className="slip px-4 pt-3.5 pb-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid) return;
        onAdd(from, to || from);
        setFrom('');
        setTo('');
      }}
    >
      <h2 className="section-title">Time away</h2>
      <p className="mt-1 text-small text-muted text-pretty">A trip or days off: every class in it counts as a bunk.</p>
      {/* Side by side only where a date field gets about its natural 157px; on narrower phones it would clip, so they stack.
          grid-cols-1 on each label (a minmax(0,1fr) track) keeps a field inside its column when it is a pixel short. */}
      <div className="mt-3 grid grid-cols-1 items-end gap-3 min-[390px]:grid-cols-2 phone:grid-cols-[1fr_1fr_auto]">
        <label className="grid grid-cols-1 gap-1.5 text-small font-semibold">From<input type="date" required min={min} max={max} value={from} onChange={(event) => setFrom(event.target.value)} className="input-box" /></label>
        <label className="grid grid-cols-1 gap-1.5 text-small font-semibold">To<input type="date" min={from || min} max={max} value={to} onChange={(event) => setTo(event.target.value)} className="input-box" /></label>
        <button type="submit" disabled={!valid} className="btn-secondary col-span-full h-12 phone:col-span-1">Add</button>
      </div>
    </form>
  );
}

type Item = { start: string; label: string; periods: number; notes: string[]; remove: () => Plan };

/** The plan as a list, soonest first: stretches of time away and single days. Removing one can be undone for a few seconds. */
function PlanList({ state }: { state: PlanState }) {
  const { plan, coverage, plannable, plannableKeys, update } = state;
  const [undo, setUndo] = useState<{ plan: Plan; label: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 5000);
    return () => clearTimeout(timer);
  }, [undo]);

  const ranges: Item[] = coverage.ranges.map((range) => ({
    start: range.from,
    label: spanLabel(range),
    periods: range.periods,
    notes: [
      ...range.exams.map((exam) => `${exam.name} in it: you’ll need to be there`),
      range.unlistedFrom ? `from ${formatWeekdayDay(range.unlistedFrom)}, counts once CampX lists the classes` : null,
      range.includesToday ? 'today counts once CampX marks it' : null,
    ].filter((note): note is string => note !== null),
    remove: () => removeAway(plan, range),
  }));
  const days = new Map<string, string[]>();
  for (const key of plan.classes) days.set(key.slice(0, 10), [...(days.get(key.slice(0, 10)) ?? []), key]);
  const singles: Item[] = [...days].map(([date, keys]) => {
    const ofDay = plannable.filter((session) => session.date === date);
    const whole = ofDay.length > 0 && ofDay.every((session) => coverage.keys.has(answerKey(session)));
    // A planned class the timetable stopped listing (a holiday added, or CampX listing a special Saturday
    // differently from the one dontbunk filled in) is kept but not counted: say so rather than drop it unseen.
    const gone = keys.filter((key) => !plannableKeys.has(key)).length;
    const counted = keys.length - gone;
    return {
      start: date,
      label: formatWeekdayDay(date),
      periods: coverage.byDate.get(date) ?? 0,
      notes: [
        whole ? 'whole day' : counted > 0 ? `${counted} ${counted === 1 ? 'class' : 'classes'}` : null,
        gone > 0 ? `${gone} ${gone === 1 ? 'class' : 'classes'} not on the timetable any more` : null,
      ].filter((note): note is string => note !== null),
      remove: () => removeDay(plan, date),
    };
  });
  const items = [...ranges, ...singles].sort((a, b) => a.start.localeCompare(b.start));

  if (items.length === 0 && !undo) return null;
  return (
    <section aria-labelledby="plan-list" className="slip px-4 pt-3.5 pb-2">
      <div className="flex items-center justify-between gap-3">
        <h2 id="plan-list" className="section-title">Your plan</h2>
        {items.length > 0 && !confirming && <button type="button" onClick={() => setConfirming(true)} className="btn-quiet-muted">Clear plan</button>}
      </div>
      {confirming && (
        <div role="alertdialog" aria-labelledby="clear-plan" className="mt-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-y border-rule py-2">
          <p id="clear-plan" className="text-[14px] font-semibold">Clear the whole plan?</p>
          <span className="flex gap-4">
            <button type="button" onClick={() => { setUndo({ plan, label: 'Plan cleared' }); update(EMPTY_PLAN); setConfirming(false); }} className="btn-quiet">Clear</button>
            <button type="button" onClick={() => setConfirming(false)} className="btn-quiet-muted">Keep</button>
          </span>
        </div>
      )}
      <ul className="divide-y divide-rule">
        {items.map((item) => (
          <li key={`${item.start}-${item.label}`} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <p className="text-[14px] leading-[1.3] font-semibold">{item.label}</p>
              <p className="mt-0.5 text-caption text-muted"><Phrases parts={[periodsLabel(item.periods), ...item.notes]} /></p>
            </div>
            <button type="button" aria-label={`Remove ${item.label}`} onClick={() => { setUndo({ plan, label: `Removed ${item.label}` }); update(item.remove()); }} className="btn-quiet-muted shrink-0">Remove</button>
          </li>
        ))}
      </ul>
      <p role="status" className="min-h-0 text-small">
        {undo && (
          <span className="flex items-center justify-between gap-3 border-t border-rule py-1">
            <span>{undo.label}.</span>
            <button type="button" onClick={() => { update(undo.plan); setUndo(null); }} className="btn-quiet">Undo</button>
          </span>
        )}
      </p>
    </section>
  );
}
