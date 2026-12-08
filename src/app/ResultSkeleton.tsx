import type { CSSProperties } from 'react';

/** Staggers a skeleton's sweep; children inherit it unless they set their own. */
export const sweepDelay = (seconds: number) => ({ '--delay': `${seconds}s` }) as CSSProperties;

/** Label, value and note widths for the four stats, varied the way their words are. */
const STATS = [[68, 46, 78], [74, 48, 96], [82, 64, 62], [92, 50, 70]] as const;

/**
 * The result card's skeleton: the tier band, the number and its sentence, the now line and stamp,
 * then the stats. Drawn to the card's sizes, so nothing jumps when the real one takes its place.
 * Used while the page loads, and while a returning student's saved answers are read.
 */
export function ResultSkeleton({ delay = 0, untilRead }: {
  /** When its sweep starts, so it runs in order with the skeletons around it. */
  delay?: number;
  /** Marks it as a stand-in shown only when saved answers cover every question, or a saved plan is waiting to be read (see SyncedResult). */
  untilRead?: 'kept' | 'planned';
}) {
  return (
    <div aria-hidden="true" data-until-read={untilRead} className="frame @container mb-1" style={sweepDelay(delay)}>
      <div className="skeleton h-10 border-b-2 border-edge" />
      <div className="px-4 pt-3.5 pb-[21px]">
        <div className="flex items-end gap-3.5">
          <div className="skeleton h-[88px] w-24 shrink-0" />
          <div className="grid flex-1 gap-[9px] pb-1.5">
            <div className="skeleton h-3.5 w-[86%]" />
            <div className="skeleton h-3.5 w-[62%]" />
          </div>
        </div>
        <div className="skeleton mt-[18px] h-3 w-[58%]" />
        <div className="skeleton mt-3 h-2.5 w-[44%]" />
      </div>
      <div className="grid grid-cols-2 gap-x-3.5 gap-y-4 border-t border-edge px-4 pt-3.5 pb-4 @[560px]:grid-cols-4" style={sweepDelay(delay + 0.08)}>
        {STATS.map(([label, value, note], index) => (
          <div key={index} className="pt-1 pb-[3px]">
            <div className="skeleton h-2.5" style={{ width: label }} />
            <div className="skeleton mt-3 h-6" style={{ width: value }} />
            <div className="skeleton mt-2 h-2.5" style={{ width: note }} />
          </div>
        ))}
      </div>
    </div>
  );
}
