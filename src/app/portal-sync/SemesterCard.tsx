'use client';

import type { AttendanceResult } from '@/domain/attendance/types';
import { formatWeekdayDay } from '@/lib/format-date';
import { fitDisplaySize } from './ResultCard';
import { Phrases } from '../Phrases';

/**
 * Stands in for the result card when there's no bunk advice to give: the semester hasn't got going on
 * CampX yet (`waiting`), or it's over (`over`). Plain, like the locked card: nothing here is urgent.
 */
export function SemesterCard({ phase, semNo, result, startsOn, todayIso, target }: {
  phase: 'waiting' | 'over';
  semNo: number;
  result: AttendanceResult;
  /** The semester's first day from the calendar file, if known. */
  startsOn: string | null;
  todayIso: string;
  target: number;
}) {
  if (phase === 'waiting') {
    const later = startsOn !== null && startsOn > todayIso;
    return (
      <section className="slip" role="status" aria-labelledby="semester-heading">
        <div className="flex h-10 items-center border-b border-rule bg-tile px-4">
          <h2 id="semester-heading" className="text-[14px] leading-none font-bold">
            {later ? `Semester ${semNo} starts ${formatWeekdayDay(startsOn)}` : `Semester ${semNo} has just started`}
          </h2>
        </div>
        <div className="px-4 pt-3.5 pb-4">
          <p className="text-[17.5px] leading-[1.28] font-bold tracking-[-.01em] text-balance">Nothing to work out yet.</p>
          <p className="mt-2 text-[14px] leading-[1.4] text-muted">
            No classes are marked and CampX hasn&rsquo;t listed your timetable. Your bunk budget shows up here once it has.
          </p>
        </div>
      </section>
    );
  }

  const final = `${result.currentPercentage.toFixed(2)}%`;
  const gap = result.currentPercentage - target;
  return (
    <section className="slip @container" role="status" aria-labelledby="semester-heading">
      <div className="flex h-10 items-center border-b border-rule bg-tile px-4">
        <h2 id="semester-heading" className="text-[14px] leading-none font-bold">Semester {semNo} is over</h2>
      </div>
      <div className="px-4 pt-3.5 pb-4">
        <div className="flex flex-wrap items-baseline-last gap-x-3.5 gap-y-1">
          <p className="-ml-[3px] flex-none font-display leading-none tracking-[-.01em] whitespace-nowrap" style={{ fontSize: fitDisplaySize(final, 72, 32) }}>{final}</p>
          <p className="max-w-[21em] flex-[1_1_150px] text-[17.5px] leading-[1.28] font-bold tracking-[-.01em] text-balance">your final attendance</p>
        </div>
        <p className="mt-3.5 text-[14px] leading-[1.4]">
          <Phrases
            parts={[
              `${result.attendedPeriods} of ${result.heldPeriods} periods`,
              gap >= 0 ? `Cleared ${target}%` : `${Math.abs(gap).toFixed(2)} points short of ${target}%`,
            ]}
          />
        </p>
        <p className="mt-2 text-[14px] leading-[1.4] text-muted">The next semester shows up here once CampX moves you up.</p>
      </div>
    </section>
  );
}
