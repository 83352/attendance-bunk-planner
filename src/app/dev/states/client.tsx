'use client';

import { useEffect, useState, type ReactNode } from 'react';
import ErrorPage from '@/app/error';
import { SubjectsCard, type SubjectsPhase } from '@/app/portal-sync/SubjectsCard';
import type { PortalSubjectAttendance } from '@/lib/portal/campx-client';
import { clearPlans, clearSavedAnswers, saveAnswer, writeRawPlans, type Answer } from '@/lib/portal/saved-answers';

/** Puts a scenario's answers in localStorage (or clears them), as a returning student would have them. */
export function SeedAnswers({ answers }: { answers: Record<string, Answer> | null }) {
  useEffect(() => {
    clearSavedAnswers();
    if (!answers) return;
    const keys = Object.keys(answers);
    for (const key of keys) saveAnswer(key, answers[key], keys);
  }, [answers]);
  return null;
}

/** Puts a scenario's saved plan in localStorage (or clears it). After SeedAnswers, which clears it too. */
export function SeedPlans({ plans }: { plans: string | null }) {
  useEffect(() => {
    clearPlans();
    if (plans) writeRawPlans(plans);
  }, [plans]);
  return null;
}

/**
 * `arrive=1` mounts the scenario after the page is up, as a sign-in would, so its arrival motion plays;
 * `arrive=900` first waits that many milliseconds; `arrive=click` waits for a tap on #arrive (for a motion capture).
 */
export function Arrive({ delayMs, children }: { delayMs: number | null; children: ReactNode }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (delayMs === null) return;
    const timer = setTimeout(() => setShown(true), delayMs);
    return () => clearTimeout(timer);
  }, [delayMs]);
  if (shown) return children;
  return delayMs === null ? <button id="arrive" type="button" className="btn-secondary" onClick={() => setShown(true)}>Sign in</button> : null;
}

export function SubjectsPreview({ phase, available, subjects }: { phase: SubjectsPhase; available: boolean; subjects: PortalSubjectAttendance[] }) {
  return <SubjectsCard semNo={4} target={75} available={available} onLateIssue={() => {}} preview={{ phase, subjects }} />;
}

export function ErrorPreview() {
  return <ErrorPage error={new Error('Preview')} reset={() => window.location.reload()} />;
}

/**
 * For screenshots of interaction states: `press=Log out|Cancel` clicks each control whose
 * aria-label or text contains that name, in order, once the page is interactive;
 * `still=1` turns all animation and transitions off so nothing is caught mid-move (`still=loops`: only the
 * repeating ones, the status dot, skeleton sweep and dots, so a motion capture times the entrance alone);
 * `scheme=light` keeps the light palette when the machine is set to dark.
 */
export function DevTools({ press, still, light }: { press?: string; still?: 'all' | 'loops'; light?: boolean }) {
  useEffect(() => {
    if (light) {
      // Switched with transitions held off, so colours snap instead of fading in from dark
      // (a motion capture freezes the clock at load and would catch them halfway).
      const hold = document.createElement('style');
      hold.textContent = '*,*::before,*::after{transition:none!important}';
      document.head.append(hold);
      document.documentElement.dataset.scheme = 'light';
      void document.documentElement.offsetHeight;
      hold.remove();
    }
    if (still) {
      const style = document.createElement('style');
      style.textContent = still === 'all'
        ? '*,*::before,*::after,::backdrop{animation:none!important;transition:none!important}'
        : '.animate-status-ping,.skeleton::after,.dot-pulse,.indeterminate-bar{animation:none!important}';
      // The Next.js dev badge sits over the page's bottom-left corner; screenshots and captures shouldn't show it.
      style.textContent += 'nextjs-portal{display:none!important}';
      document.head.append(style);
    }
    if (!press) return;
    const names = press.split('|').map((name) => name.trim()).filter(Boolean);
    let cancelled = false;
    void (async () => {
      for (const name of names) {
        await new Promise((resolve) => setTimeout(resolve, 80));
        if (cancelled) return;
        const labelOf = (element: HTMLElement) => (element.getAttribute('aria-label') ?? element.textContent ?? '').replace(/\s+/g, ' ').trim();
        const candidates = [...document.querySelectorAll<HTMLElement>('button, summary, a, [role="button"], input')];
        // An exact label wins, so "Close" finds the pop-up's Close and not "Close how it works".
        const target = candidates.find((element) => labelOf(element) === name) ?? candidates.find((element) => labelOf(element).includes(name));
        target?.click();
      }
    })();
    return () => { cancelled = true; };
  }, [press, still, light]);
  return null;
}
