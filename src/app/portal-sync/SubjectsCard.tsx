'use client';

import { useRef, useState, type CSSProperties } from 'react';
import { isStalePage } from '@/lib/action-errors';
import { subjectRows } from '@/lib/portal/subject-status';
import { ChevronDownIcon } from '../icons';
import { Phrases } from '../Phrases';
import { fetchSubjects, type SubjectsState } from './actions';

/** `stale`: this tab is from before a deploy and can't reach the new server until it's reloaded. */
export type SubjectsPhase = 'idle' | 'loading' | 'waiting' | 'stale' | SubjectsState['status'];
type Phase = SubjectsPhase;
type Subjects = Extract<SubjectsState, { status: 'ready' }>['subjects'];

/** After this long we stop showing a plain loader and say CampX is being slow. */
const SLOW_NOTICE_MS = 8_000;

/** Widths of the loading rows' name and count bars, varied so they read as a list. */
const SKELETON_ROWS = [['58%', '34%'], ['44%', '28%'], ['66%', '31%']] as const;

/**
 * Every subject's attendance against the target, lowest first. A closed
 * dropdown: the portal's per-subject summary is its slowest call (30-90 s
 * lately), so it is only fetched when the student opens this, never with the
 * first screen.
 */
export function SubjectsCard({ semNo, target, available, onLateIssue, preview }: {
  semNo: number;
  target: number;
  /** False when the sign-in wasn't kept (the server has no SESSION_SECRET): there is nothing to fetch the subjects with. */
  available: boolean;
  onLateIssue: (kind: 'no-cookie' | 'rejected' | 'maintenance') => void;
  /** Dev states page only: open in a fixed phase, without fetching. */
  preview?: { phase: SubjectsPhase; subjects?: Subjects };
}) {
  const [phase, setPhase] = useState<Phase>(preview?.phase ?? 'idle');
  const [subjects, setSubjects] = useState<Subjects>(preview?.subjects ?? []);
  const slowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = async () => {
    setPhase('loading');
    slowTimer.current = setTimeout(() => setPhase((current) => (current === 'loading' ? 'waiting' : current)), SLOW_NOTICE_MS);
    let result: SubjectsState;
    try {
      result = await fetchSubjects(semNo);
    } catch (error) {
      // Not CampX: the call to our own server failed, so don't let the "CampX is slow" notice run on.
      if (slowTimer.current) clearTimeout(slowTimer.current);
      setPhase(isStalePage(error) ? 'stale' : 'error');
      return;
    }
    if (slowTimer.current) clearTimeout(slowTimer.current);
    if (result.status === 'ready') setSubjects(result.subjects);
    // These two replace the whole page (back to sign-in, or the maintenance notice), so they're handed up.
    if (result.status === 'expired') return onLateIssue(result.why);
    if (result.status === 'maintenance') return onLateIssue('maintenance');
    setPhase(result.status);
  };

  const rows = subjectRows(subjects, target);
  const below = rows.filter((row) => row.belowTarget).length;
  const busy = phase === 'loading' || phase === 'waiting';
  // The closed row says how it went, so a failure still shows once the student folds it away.
  const status =
    phase === 'ready' ? (below > 0 ? `${below} below ${target}%` : `All at or above ${target}%`)
    : !available ? 'Not available right now'
    : phase === 'slow' || phase === 'error' ? 'Couldn’t load'
    : phase === 'stale' ? 'Reload to see them'
    : 'See each subject';

  return (
    <details
      className="group slip"
      open={preview ? true : undefined}
      onToggle={(event) => { if (available && !preview && (event.currentTarget as HTMLDetailsElement).open && phase === 'idle') void load(); }}
    >
      <summary className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 pr-3.5 pl-4 transition-colors duration-150 hover:bg-tile">
        <span className="section-title">Subjects</span>
        <span className={`inline-flex items-center gap-[7px] text-small leading-none font-semibold ${phase === 'ready' ? (below > 0 ? 'text-error' : 'text-present') : 'text-muted'}`}>
          {status}
          <ChevronDownIcon size={13} className="transition-transform duration-320 ease-out group-open:rotate-180" />
        </span>
      </summary>

      <div className="border-t border-rule px-4 pt-3.5 pb-4">
        {!available && (
          <p className="text-[14px] leading-[1.45] text-muted normal-nums">
            Subjects need a kept sign-in, which isn&rsquo;t available right now. Your result doesn&rsquo;t depend on them.
          </p>
        )}

        {busy && (
          <div role="status" aria-live="polite" className="grid gap-3">
            <div aria-hidden="true" className="h-0.5 overflow-hidden bg-rule">
              <div className="indeterminate-bar h-full w-1/3 bg-ink" />
            </div>
            <p className="flex items-center gap-2 text-small text-muted">
              {phase === 'waiting' ? 'CampX is taking longer than usual' : 'Loading your subjects'}
              <span aria-hidden="true" className="inline-flex gap-1">
                <i className="dot-pulse" /><i className="dot-pulse" style={{ animationDelay: '.15s' }} /><i className="dot-pulse" style={{ animationDelay: '.3s' }} />
              </span>
            </p>
            {phase === 'waiting' && <p className="text-caption text-muted">Your result doesn&rsquo;t depend on it. Keep this open or come back later.</p>}
            {/* Three placeholder rows in the list's own shape: a name and a percentage, then the count line. The row's --delay staggers its bars. */}
            <div aria-hidden="true" className="divide-y divide-rule">
              {SKELETON_ROWS.map(([name, count], index) => (
                <div key={index} className="flex h-12 flex-col justify-center gap-2" style={{ '--delay': `${index * 0.12}s` } as CSSProperties}>
                  <div className="flex items-center justify-between gap-4">
                    <div className="skeleton h-3" style={{ width: name }} />
                    <div className="skeleton h-3 w-11" />
                  </div>
                  <div className="skeleton h-2.5" style={{ width: count }} />
                </div>
              ))}
            </div>
          </div>
        )}

        {phase === 'stale' && (
          <div role="alert" className="grid animate-enter justify-items-start gap-3 text-[14px] leading-[1.45]">
            <p>dontbunk was just updated. Reload the page to see your subjects.</p>
            <button type="button" onClick={() => window.location.reload()} className="btn-secondary">Reload</button>
          </div>
        )}

        {(phase === 'slow' || phase === 'error') && (
          <div role="alert" className="grid animate-enter justify-items-start gap-3 text-[14px] leading-[1.45]">
            <p>{phase === 'slow' ? 'CampX didn’t answer in time.' : 'Couldn’t load the subjects.'}</p>
            <button type="button" onClick={() => void load()} className="btn-secondary">Try again</button>
          </div>
        )}

        {phase === 'ready' && (
          <ul className="divide-y divide-rule">
            {rows.map((row, index) => (
              <li key={row.name} style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }} className="animate-enter py-3 first:pt-0 last:pb-0">
                <div className="flex items-baseline justify-between gap-4">
                  {/* min-w-0: a name longer than the row wraps (breaking a very long word) beside the percentage, never under or past it. */}
                  <span className="min-w-0 text-[14px] leading-[1.3] font-semibold">{row.name}</span>
                  <span className={`shrink-0 text-[14px] leading-[1.3] font-bold ${row.belowTarget ? 'text-error' : ''}`}>{row.percentage.toFixed(2)}%</span>
                </div>
                <p className={`mt-0.5 text-caption ${row.belowTarget ? 'text-error' : 'text-muted'}`}>
                  <Phrases parts={[
                    `${row.attended} of ${row.held} attended`,
                    row.belowTarget && (row.classesNeeded === null ? 'can’t reach this target' : `needs ${row.classesNeeded} more ${row.classesNeeded === 1 ? 'period' : 'periods'} in a row`),
                  ]} />
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
