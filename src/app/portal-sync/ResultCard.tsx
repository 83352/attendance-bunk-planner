'use client';

import type { AttendanceResult } from '@/domain/attendance/types';
import { formatWeekdayDay } from '@/lib/format-date';
import { useCountUp } from '@/lib/use-count-up';
import { InfoTip } from '../InfoTip';
import type { Tier } from './result-tier';

const TIER_STYLES: Record<Tier, string> = {
  lime: 'bg-lime text-lime-ink',
  yellow: 'bg-hero-yellow text-hero-yellow-ink',
  orange: 'bg-hero-orange text-hero-orange-ink',
  red: 'bg-hero-danger text-hero-danger-ink',
};
const TIER_LABELS: Record<Tier, string> = { lime: 'Safe', yellow: 'Careful', orange: 'Tight', red: 'Danger' };
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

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

/** The headline answer plus the numbers behind it. Everything is measured against 75%, the college minimum. */
export function ResultCard({ result, tier, fetchedAt }: { result: AttendanceResult; tier: Tier; /** When CampX was read, for the "Updated" stamp. */ fetchedAt: number }) {
  const target = result.targetPercentage;
  const recovery = result.recoveryToTarget;
  // Below 75% there are two cases: a run of periods gets you back, or nothing does this semester.
  const unreachable = !recovery.reachable;
  const needsRecovery = unreachable || (recovery.periodsRequired ?? 0) > 0;
  const mode = unreachable ? 'unreachable' : needsRecovery ? 'recovery' : 'budget';
  const headline = mode === 'unreachable' ? recovery.bestAchievablePercentage : mode === 'recovery' ? (recovery.periodsRequired ?? 0) : result.maximumBunks;
  const shownHeadline = useCountUp(headline);
  const { min, max } = result.fullDaysRange;
  const backBy = recovery.completesOn ? formatWeekdayDay(recovery.completesOn) : null;
  const days = recovery.minimumCollegeDays ?? 0;

  const title = mode === 'unreachable' ? 'Best you can finish' : mode === 'recovery' ? `Get back to ${target}%` : 'Your bunk budget';
  const shown = mode === 'unreachable' ? `${shownHeadline.toFixed(2)}%` : String(Math.round(shownHeadline));
  const finalHeadline = mode === 'unreachable' ? `${headline.toFixed(2)}%` : String(headline);
  const explanation = mode === 'unreachable'
    ? <>{target}% is out of reach this semester. Attend every period left and you finish at {recovery.bestAchievablePercentage.toFixed(2)}%.</>
    : mode === 'recovery'
      ? <>periods in a row to get back to {target}%{backBy ? <> &middot; that&rsquo;s {days} college {days === 1 ? 'day' : 'days'}, back by {backBy}</> : null}</>
      : <>periods you can bunk and still finish at {result.finalPercentageAtMaximumBunks.toFixed(2)}%</>;
  // One plain sentence for screen readers, with the final numbers rather than the counting-up ones.
  const spoken = mode === 'unreachable'
    ? `${target}% is out of reach this semester. The best you can finish at is ${finalHeadline}. You're at ${result.currentPercentage.toFixed(2)}% now.`
    : mode === 'recovery'
      ? `Attend ${headline} periods in a row to get back to ${target}%${backBy ? `, back by ${backBy}` : ''}. You're at ${result.currentPercentage.toFixed(2)}% now.`
      : `You can bunk ${headline} periods and still finish at ${result.finalPercentageAtMaximumBunks.toFixed(2)}%. You're at ${result.currentPercentage.toFixed(2)}% now.`;

  return (
    // relative z-10: lets the info tip inside open over the calendar card below instead of being clipped by it.
    <section aria-labelledby="result-heading" className="card animate-pop relative z-10">
      <p className="sr-only" aria-live="polite">{spoken}</p>
      {/* Re-mounted when the answer changes, so the flash marks the new number. */}
      <div key={`${tier}-${headline}`} className={`animate-flash p-5 phone:p-6 ${TIER_STYLES[tier]}`}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id="result-heading" className="m-0 font-term text-[14px] font-bold">{title}</h2>
          <span className="rounded-full border border-current px-2.5 py-0.5 font-term text-[12px] font-bold">{TIER_LABELS[tier]}</span>
        </div>
        <div aria-hidden="true" className="heading text-[72px] leading-[.85] tabular-nums phone:text-[88px]">{shown}</div>
        <p aria-hidden="true" className="m-0 mt-3 text-[16px] leading-[1.45] font-bold">{explanation}</p>
        <p className="m-0 mt-2 text-[14px] leading-[1.45]">
          You&rsquo;re at <strong className="tabular-nums">{result.currentPercentage.toFixed(2)}%</strong> now · {target}% needed
        </p>
        <p className="m-0 mt-1 font-term text-[12px] opacity-80">Updated {istClock(fetchedAt)} from CampX</p>
      </div>
      <div className="grid grid-cols-2 gap-px border-t border-edge bg-edge phone:grid-cols-4">
        <Stat label="Held so far" value={<Count value={result.heldPeriods} />} note={`${result.attendedPeriods} attended`} />
        <Stat
          label="Periods left"
          value={<Count value={result.regularRemainingPeriods} />}
          note={result.examPeriodsRemaining > 0 ? `+${result.examPeriodsRemaining} exam periods` : `${result.teachingWeeks} teaching weeks`}
        />
        {mode === 'budget' && (
          <>
            <Stat
              label="Full days off"
              value={min === max ? <Count value={min} /> : <><Count value={min} />–<Count value={max} /></>}
              note="left to take"
              tip={<InfoTip label="How full days off is worked out">{daysRangeTip(result)}</InfoTip>}
            />
            <Stat label="Bunks per week" value={<Count value={result.periodsPerWeek} decimals={1} />} note="on average" />
          </>
        )}
        {mode === 'recovery' && (
          <>
            <Stat label={`Back at ${target}% by`} value={backBy ?? '—'} note={`${days} college ${days === 1 ? 'day' : 'days'} in a row`} />
            <Stat label="Attend all, finish at" value={<><Count value={recovery.bestAchievablePercentage} decimals={2} />%</>} note="if you miss nothing" />
          </>
        )}
        {mode === 'unreachable' && (
          <>
            <Stat label="Best finish" value={<><Count value={recovery.bestAchievablePercentage} decimals={2} />%</>} note="attending every period" />
            <Stat label={`Short of ${target}%`} value={<Count value={Math.max(0, target - recovery.bestAchievablePercentage)} decimals={2} />} note="percentage points" />
          </>
        )}
      </div>
    </section>
  );
}

function Count({ value, decimals = 0 }: { value: number; decimals?: number }) {
  return <>{useCountUp(value).toFixed(decimals)}</>;
}

function Stat({ label, value, note, tip }: { label: string; value: React.ReactNode; note: string; tip?: React.ReactNode }) {
  return (
    // Column flex with the number pushed down: when a label wraps on a narrow phone, the numbers in a row still line up.
    <div className="flex flex-col bg-paper px-2.5 py-3 min-[360px]:px-3">
      <span className="eyebrow-text flex items-center gap-1 text-[12px] text-muted">{label}{tip}</span>
      <strong className="heading mt-auto block pt-1 text-[24px] tabular-nums">{value}</strong>
      <small className="block font-term text-[12px] text-muted min-[360px]:text-[13px]">{note}</small>
    </div>
  );
}
