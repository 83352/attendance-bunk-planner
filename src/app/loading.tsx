import { PageShell } from './PageShell';
import { ResultSkeleton, sweepDelay as delay } from './ResultSkeleton';

/** The calendar key's label widths: four down the first column, three down the second. */
const KEY = [56, 92, 82, 104, 46, 34, 98] as const;

/**
 * Skeleton of the signed-in page (title, result, subjects, calendar), drawn to the real
 * blocks' sizes so the page doesn't jump when it arrives. Same two columns at lg.
 */
export default function Loading() {
  return (
    <PageShell>
      <div aria-busy="true" className="grid gap-3.5">
        <p role="status" className="sr-only">Loading your attendance</p>

        {/* The signed-in bar: "Can I bunk?" and the status line. */}
        <div aria-hidden="true">
          <div className="skeleton h-7 w-[168px] lg:h-8" />
          <div className="mt-[7px] flex h-4 items-center">
            <div className="skeleton h-3 w-[200px]" style={delay(0.04)} />
          </div>
        </div>

        <div aria-hidden="true" className="grid gap-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)] lg:items-start lg:gap-x-8">
          <div className="grid gap-3.5">
            <ResultSkeleton delay={0.08} />

            {/* Subjects: the closed dropdown. */}
            <div className="slip flex h-[58px] items-center justify-between gap-3 pr-3.5 pl-4" style={delay(0.24)}>
              <div className="skeleton h-3.5 w-[78px]" />
              <div className="skeleton h-3 w-[124px]" />
            </div>
          </div>

          {/* The calendar: month and arrows, weekday letters, five weeks of tiles, the tap hint and the key. */}
          <div className="slip px-3 pt-2.5 pb-3.5 lg:px-5 lg:pt-4 lg:pb-5">
            <div className="flex items-center justify-between pl-1" style={delay(0.12)}>
              <div className="skeleton h-3.5 w-[124px]" />
              <div className="flex gap-2">
                <div className="skeleton size-11" />
                <div className="skeleton size-11" />
              </div>
            </div>
            <div className="mt-3 mb-1.5 grid h-3 grid-cols-7 items-center gap-1">
              {Array.from({ length: 7 }, (_, column) => <div key={column} className="skeleton mx-auto h-2.5 w-4" style={delay(0.12 + column * 0.04)} />)}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: 35 }, (_, index) => (
                <div key={index} className="skeleton h-[46px] lg:h-14" style={delay(0.16 + (Math.floor(index / 7) + (index % 7)) * 0.04)} />
              ))}
            </div>
            <div className="mt-2.5 flex h-4 items-center justify-center">
              <div className="skeleton h-2.5 w-[150px]" style={delay(0.56)} />
            </div>
            <div className="mt-3 grid grid-flow-col grid-cols-2 grid-rows-4 gap-x-3 gap-y-[7px] border-t border-rule px-1 pt-3" style={delay(0.6)}>
              {KEY.map((width, index) => (
                <div key={index} className="flex h-[18px] items-center gap-2">
                  <div className="skeleton size-3.5 shrink-0" />
                  <div className="skeleton h-2.5" style={{ width }} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
