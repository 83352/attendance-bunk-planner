'use client';

import { useState } from 'react';
import type { AttendanceResult } from '@/domain/attendance/types';
import { formatWeekdayDay } from '@/lib/format-date';
import { useArrivedLater } from '@/lib/use-arrived-later';
import { useCountUp } from '@/lib/use-count-up';
import { InfoTip } from '../InfoTip';
import { Phrases } from '../Phrases';
import type { Tier } from './result-tier';

/** The band at the top of the card: each tier's colour with the ink made for it. */
const TIER_STYLES: Record<Tier, string> = {
  lime: 'bg-tier-lime text-tier-lime-ink',
  yellow: 'bg-tier-yellow text-tier-yellow-ink',
  orange: 'bg-tier-orange text-tier-orange-ink',
  red: 'bg-tier-red text-tier-red-ink',
};
const TIER_LABELS: Record<Tier, string> = { lime: 'Safe', yellow: 'Careful', orange: 'Tight', red: 'Danger' };
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * Anton's advance widths in em for what a big number is made of. Anton has no tabular figures,
 * so the 1 is narrower than the other digits; '–' is the widened range dash (`.rng`, margins included).
 */
const ANTON_EM: Partial<Record<string, number>> = { '1': 0.331, '.': 0.229, '%': 1.057, '–': 0.552 };
const ANTON_DIGIT_EM = 0.494;

/**
 * A font size that keeps an Anton number on one line inside its `@container` card: `maxPx`, or
 * smaller when `text` wouldn't fit the card's width less `insetPx` (the padding on both sides).
 * Worked out from the text itself, so the server and the browser agree; 4% spare covers other renderers.
 */
export function fitDisplaySize(text: string, maxPx: number, insetPx: number): string {
  let ems = 0;
  for (const char of text) ems += ANTON_EM[char] ?? ANTON_DIGIT_EM;
  return `min(${maxPx}px, calc((100cqi - ${insetPx}px) / ${(ems * 1.04).toFixed(3)}))`;
}

/**
 * Stat values when one of them is a date. The widest date ("Mon 20 May") is about 4.95em of Anton,
 * so all four values shrink together, just enough to keep it on one line in half the card on a small phone.
 */
const STAT_VALUE_WITH_DATE = 'text-[length:min(30px,calc((100cqi_-_46px)/10.3))] leading-none';

/** Explains the days-you-can-miss range in terms of this student's own remaining timetable. */
function daysRangeTip(result: AttendanceResult): string {
  const { min, max } = result.fullDaysRange;
  const load = result.weekdayLoad;
  if (load.length === 0) return 'No regular college days left to count.';
  const longest = load.reduce((best, day) => (day.periods > best.periods ? day : best));
  const shortest = load.reduce((best, day) => (day.periods < best.periods ? day : best));
  if (min === max) {
    return `Your days left are about the same length, so ${result.maximumBunks} bunks cover ${min} full ${min === 1 ? 'day' : 'days'} either way.`;
  }
  return `Longest day: ${WEEKDAY_NAMES[longest.weekday]} (${longest.periods} periods). Shortest: ${WEEKDAY_NAMES[shortest.weekday]} (${shortest.periods}). Skip your longest days and ${result.maximumBunks} bunks cover ${min} ${min === 1 ? 'day' : 'days'}; skip your shortest and they cover ${max}. Exam days aren't counted.`;
}

/** "Updated 4:05 pm" in IST, worked out by hand so the server and the browser print the same thing. */
function istClock(ms: number): string {
  const ist = new Date(ms + 330 * 60_000);
  const hours = ist.getUTCHours();
  const minutes = String(ist.getUTCMinutes()).padStart(2, '0');
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? 'am' : 'pm'}`;
}

/** How long after the card starts coming in its numbers start counting: once it's mostly visible. */
const COUNT_AFTER_LIFT_MS = 140;

/** The headline answer plus the numbers behind it. Everything is measured against 75%, the college minimum. */
export function ResultCard({ result, tier, fetchedAt, arrivalDelayMs = 0, restored = false, untilRead }: {
  result: AttendanceResult;
  tier: Tier;
  /** When CampX was read, for the "Updated" stamp. */
  fetchedAt: number;
  /** When the whole page arrives with it (a sign-in), how long the card waits so it lifts in after the page around it. */
  arrivalDelayMs?: number;
  /** Read on load from answers saved on an earlier visit, not unlocked by an answer just given. */
  restored?: boolean;
  /** Marks it as the first paint's result without the saved plan: hidden while a plan waits to be read (see SyncedResult). */
  untilRead?: 'unplanned';
}) {
  // Shown as is on a page that loads with it; lifts in, numbers counting, when it arrives later.
  // Read from saved answers on load, it takes its skeleton's place with a quick fade, numbers already set.
  const [restoredAtMount] = useState(restored);
  const arrived = useArrivedLater() && !restoredAtMount;
  const count: CountTiming = { delayMs: arrived ? arrivalDelayMs + COUNT_AFTER_LIFT_MS : 0, countIn: !restoredAtMount };
  const target = result.targetPercentage;
  const recovery = result.recoveryToTarget;
  // Below 75% there are two cases: a run of periods gets you back, or nothing does this semester.
  // A plan that would finish below 75% comes first: that's what the student needs to hear.
  const planned = result.plannedBunks;
  const over = result.planOverBudgetBy;
  const unreachable = !recovery.reachable;
  const needsRecovery = unreachable || (recovery.periodsRequired ?? 0) > 0;
  const mode = over > 0 ? 'over' : unreachable ? 'unreachable' : needsRecovery ? 'recovery' : 'budget';
  const headline = mode === 'over' ? over : mode === 'unreachable' ? recovery.bestAchievablePercentage : mode === 'recovery' ? (recovery.periodsRequired ?? 0) : result.maximumBunks;
  const shownHeadline = useCountUp(headline, count);
  const { min, max } = result.fullDaysRange;
  const backBy = recovery.completesOn ? formatWeekdayDay(recovery.completesOn) : null;
  const days = recovery.minimumCollegeDays ?? 0;
  // A date doesn't fit a quarter of the card at full size, so with one the stats stay two by two.
  const dateValue = mode === 'recovery' && backBy !== null;

  const title = mode === 'over' ? 'Over your bunk budget' : mode === 'unreachable' ? 'Best you can finish' : mode === 'recovery' ? `Get back to ${target}%` : 'Your bunk budget';
  const asPlanned = result.finalPercentageAsPlanned.toFixed(2);
  const shown = mode === 'unreachable' ? `${shownHeadline.toFixed(2)}%` : String(Math.round(shownHeadline));
  const finalHeadline = mode === 'unreachable' ? `${headline.toFixed(2)}%` : String(headline);
  const explanation = mode === 'over'
    ? <>planned {over === 1 ? 'bunk' : 'bunks'} over your budget. As planned, you finish at {asPlanned}%.</>
    : mode === 'unreachable'
      ? <>{target}% is out of reach this semester. Attend every period {planned > 0 ? 'you haven’t planned to bunk' : 'left'} and you finish at {recovery.bestAchievablePercentage.toFixed(2)}%.</>
      : mode === 'recovery'
        ? planned > 0
          ? <>periods to attend, apart from your {planned} planned {planned === 1 ? 'bunk' : 'bunks'}, to get back to {target}%{backBy ? <> &middot; back by {backBy}</> : null}</>
          : <>periods in a row to get back to {target}%{backBy ? <> &middot; that&rsquo;s {days} college {days === 1 ? 'day' : 'days'}, back by {backBy}</> : null}</>
        : planned > 0
          ? <>more periods you can bunk after your {planned} planned, and still finish at {result.finalPercentageAtMaximumBunks.toFixed(2)}%</>
          : <>periods you can bunk and still finish at {result.finalPercentageAtMaximumBunks.toFixed(2)}%</>;
  // One plain sentence for screen readers, with the final numbers rather than the counting-up ones.
  const plannedPhrase = `${planned} planned ${planned === 1 ? 'bunk' : 'bunks'}`;
  const spoken = (mode === 'over'
    ? `Your ${plannedPhrase} are ${over} over your bunk budget. As planned, you finish at ${asPlanned}%.`
    : mode === 'unreachable'
      ? `${target}% is out of reach this semester. The best you can finish at is ${finalHeadline}.`
      : mode === 'recovery'
        ? `Attend ${headline} periods${planned > 0 ? `, apart from your ${plannedPhrase},` : ' in a row'} to get back to ${target}%${backBy ? `, back by ${backBy}` : ''}.`
        : `You can bunk ${headline}${planned > 0 ? ` more periods after your ${plannedPhrase}` : ' periods'} and still finish at ${result.finalPercentageAtMaximumBunks.toFixed(2)}%.`)
    + ` You're at ${result.currentPercentage.toFixed(2)}% now.`;
  const valueClass = dateValue ? STAT_VALUE_WITH_DATE : undefined;
  // The band glows when an answer changes the result under it, never when the card first shows:
  // on page load nothing has changed, and on arrival the lift already carries the moment.
  const bandKey = `${tier}-${mode}-${headline}`;
  const [restingBand, setRestingBand] = useState<string | null>(bandKey);
  if (restingBand !== null && restingBand !== bandKey) setRestingBand(null);

  return (
    // relative z-10: lets the info tip inside open over the block below instead of under it.
    // mb-1: the hard shadow takes 5px of the gap, so the next block sits a little further off.
    // @container: the stats go four across once the card itself is wide enough, wherever it sits.
    // animate-lift: arriving after the page is up, it comes in flat and lifts onto its shadow.
    <section
      aria-labelledby="result-heading"
      data-until-read={untilRead}
      className={`frame @container relative z-10 mb-1 ${arrived ? 'animate-lift' : restoredAtMount ? 'animate-appear' : ''}`}
      style={arrived && arrivalDelayMs ? { animationDelay: `${arrivalDelayMs}ms` } : undefined}
    >
      <p className="sr-only" aria-live="polite">{spoken}</p>
      {/* Re-mounted when the answer changes, so the flash marks the new number. */}
      <div key={bandKey} className={`${restingBand === null ? 'animate-flash' : ''} flex h-10 items-center justify-between gap-3 border-b-2 border-edge pr-3.5 pl-4 ${TIER_STYLES[tier]}`}>
        <h2 id="result-heading" tabIndex={-1} className="text-[14px] leading-none font-bold">{title}</h2>
        <span className="shrink-0 text-[15px] leading-none font-extrabold tracking-[-.005em]">{TIER_LABELS[tier]}</span>
      </div>
      <div className="px-4 pt-3.5 pb-[18px]">
        {/* The number and its sentence read as one statement; a wide number ("71.23%") puts the sentence underneath. */}
        <div className="flex flex-wrap items-baseline-last gap-x-3.5 gap-y-1">
          {/* Sized from the final number, so a wide one still fits a small phone and nothing jumps while it counts. */}
          <div
            aria-hidden="true"
            className="-ml-[3px] flex-none font-display text-hero tracking-[-.01em] whitespace-nowrap"
            style={{ fontSize: fitDisplaySize(finalHeadline, 96, 32) }}
          >
            {shown}
          </div>
          {/* Kept to two or three short lines on a wide card, so it still reads as one statement with the number. */}
          <p aria-hidden="true" className="max-w-[21em] flex-[1_1_150px] text-[17.5px] leading-[1.28] font-bold tracking-[-.01em] text-balance">{explanation}</p>
        </div>
        <p className="mt-3.5 text-[14px] leading-[1.4]">
          <Phrases parts={[<>You&rsquo;re at <strong className="font-bold">{result.currentPercentage.toFixed(2)}%</strong> now</>, `${target}% needed`, mode !== 'over' && planned > 0 && plannedPhrase]} />
        </p>
        <p className="mt-[5px] font-mono text-[12px] leading-[1.4] font-medium text-muted">Updated {istClock(fetchedAt)} from CampX</p>
      </div>
      <dl className={`grid grid-cols-2 gap-x-3.5 gap-y-4 border-t border-edge px-4 pt-3.5 pb-4 ${dateValue ? '' : '@[560px]:grid-cols-4'}`}>
        <Stat label="Held so far" value={<Count value={result.heldPeriods} count={count} />} note={`${result.attendedPeriods} attended`} valueClass={valueClass} />
        <Stat
          label="Periods left"
          value={<Count value={result.regularRemainingPeriods} count={count} />}
          note={result.examPeriodsRemaining > 0 ? `+${result.examPeriodsRemaining} exam periods` : `${result.teachingWeeks} teaching weeks`}
          valueClass={valueClass}
        />
        {mode === 'budget' && (
          <>
            <Stat
              label="Full days off"
              value={min === max ? <Count value={min} count={count} /> : <><Count value={min} count={count} /><span className="rng">–</span><Count value={max} count={count} /></>}
              note="left to take"
              tip={<InfoTip label="How full days off is worked out">{daysRangeTip(result)}</InfoTip>}
            />
            <Stat label="Bunks per week" value={<Count value={result.periodsPerWeek} decimals={1} count={count} />} note="on average" />
          </>
        )}
        {mode === 'over' && (
          <>
            <Stat label="Planned bunks" value={<Count value={planned} count={count} />} note={`on ${result.plannedBunkDays} ${result.plannedBunkDays === 1 ? 'day' : 'days'}`} />
            <Stat label="Finish as planned" value={<><Count value={result.finalPercentageAsPlanned} decimals={2} count={count} />%</>} note="attending the rest" />
          </>
        )}
        {mode === 'recovery' && (
          <>
            <Stat label={`Back at ${target}% by`} value={backBy ?? '—'} note={`${days} college ${days === 1 ? 'day' : 'days'}${planned > 0 ? '' : ' in a row'}`} valueClass={valueClass} />
            <Stat label="Attend all, finish at" value={<><Count value={recovery.bestAchievablePercentage} decimals={2} count={count} />%</>} note="if you miss nothing" valueClass={valueClass} />
          </>
        )}
        {mode === 'unreachable' && (
          <>
            <Stat label="Best finish" value={<><Count value={recovery.bestAchievablePercentage} decimals={2} count={count} />%</>} note="attending every period" />
            <Stat label={`Short of ${target}%`} value={<Count value={Math.max(0, target - recovery.bestAchievablePercentage)} decimals={2} count={count} />} note="percentage points" />
          </>
        )}
      </dl>
    </section>
  );
}

/** When the card's numbers start counting, and whether they count at all. */
type CountTiming = { delayMs: number; countIn: boolean };

function Count({ value, decimals = 0, count }: { value: number; decimals?: number; count: CountTiming }) {
  return <>{useCountUp(value, count).toFixed(decimals)}</>;
}

function Stat({ label, value, note, tip, valueClass = 'text-stat' }: { label: string; value: React.ReactNode; note: string; tip?: React.ReactNode; /** The value's size: 30px unless a date has to fit. */ valueClass?: string }) {
  return (
    // Three rows of the list's own grid (label, value, note), so a row's numbers line up even when a label or a note wraps.
    <div className="row-span-3 grid min-w-0 grid-rows-subgrid gap-y-0">
      <dt className="flex items-center gap-[5px] self-end text-[12.5px] leading-[18px] font-semibold text-muted">{label}{tip}</dt>
      <dd className={`pt-1 font-display tracking-[.005em] whitespace-nowrap ${valueClass}`}>{value}</dd>
      <dd className="mt-[3px] text-caption text-muted">{note}</dd>
    </div>
  );
}
