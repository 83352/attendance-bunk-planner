'use server';

import { headers } from 'next/headers';
import { after } from 'next/server';
import { SITE_UNDER_MAINTENANCE } from '@/lib/maintenance';
import { PortalContractError } from '@/lib/portal/contract';
import type { CalendarOverrides } from '@/lib/portal/calendar-overrides';
import { cachedSubjects, forgetSession } from '@/lib/portal/portal-cache';
import { PortalRefusedError, PortalSessionExpiredError, PortalSlowError, sessionAge, signIn, signOut, type CallTiming, type PortalSession, type PortalSubjectAttendance, type PortalSyncResult } from '@/lib/portal/campx-client';
import { describeError, recordPortalEvent } from '@/lib/portal/event-log';
import { createRateLimiter } from './rate-limit';
import { endRemembering, hasRememberedSignIn, startRemembering, takeRememberedSignIn } from './remember';
import { clearStoredSession, loadSyncState, readStoredSession, storeSession } from './session';

// Failed sign-ins only: five wrong passwords for one roll number, or twenty
// from one address, pause further attempts for 15 minutes (see rate-limit.ts).
const WINDOW_MS = 15 * 60 * 1000;
const byRollNumber = createRateLimiter({ max: 5, windowMs: WINDOW_MS });
const byAddress = createRateLimiter({ max: 20, windowMs: WINDOW_MS });

const waitMessage = (seconds: number) => `Too many failed sign-ins. Try again in ${Math.ceil(seconds / 60)} ${Math.ceil(seconds / 60) === 1 ? 'minute' : 'minutes'}.`;

export type PortalSyncState =
  | { status: 'idle'; /** Shown above the sign-in form, e.g. after logging out. */ notice?: string }
  /** The portal no longer answers the way dontbunk expects (see contract.ts): the whole site is blocked until it is fixed. */
  | { status: 'maintenance' }
  /** CampX ended the sign-in and the student chose "Keep me signed in": the page asks to be signed back in (intent `resume`) as soon as it loads. */
  | { status: 'resuming' }
  | { status: 'error'; message: string; /** Which portal calls ran and how long each took, shown under the error when something was slow or failed. */ timings?: CallTiming[]; /** The stored sign-in is no longer valid, so the form should be shown. */ sessionExpired?: boolean }
  | {
      status: 'success';
      data: PortalSyncResult;
      overrides: CalendarOverrides | null;
      /** The signed-in student's roll number, if known. */
      rollNumber: string | null;
      /** Whether the sign-in is kept for later requests. Without it (no SESSION_SECRET) the subjects list can't be loaded. */
      kept: boolean;
      /** When the server built this state (ms since epoch), so the page hydrates with the same "now" it was rendered with. */
      serverNow: number;
    };

/**
 * One action for the whole signed-in lifecycle, picked by the form's `intent`:
 *  - sign in (roll number + password): the password is used for exactly one
 *    request to the portal and is never stored, logged, or sent back. Only the
 *    portal's session token is kept, in an httpOnly cookie (see session.ts).
 *    With "Keep me signed in" ticked (the default), the roll number and password are also
 *    kept, encrypted, in this student's own browser (see remember.ts).
 *  - `resume`: CampX ended the sign-in; sign in again with the kept details.
 *  - `logout`: revoke the session at the portal and delete both cookies.
 */
export async function syncFromPortal(_: PortalSyncState, formData: FormData): Promise<PortalSyncState> {
  if (SITE_UNDER_MAINTENANCE) return { status: 'maintenance' };
  const intent = String(formData.get('intent') ?? 'login');

  if (intent === 'logout') {
    const stored = await readStoredSession();
    if (stored) {
      console.log(`[portal] signed out: student tapped Log out ${sessionAge(stored)}.`);
      after(() => recordPortalEvent({ kind: 'logout', session: stored }));
      forgetSession(stored);
      await signOut(stored);
    }
    await clearStoredSession();
    await endRemembering('logout');
    return { status: 'idle', notice: 'You’re logged out. Your saved answers were cleared from this device.' };
  }

  if (intent === 'resume') return resumeSignIn();

  // Roll numbers follow ##261A##[A-Z]# — uppercased here too as a safety
  // net, in case this is ever called without the form's own live uppercasing.
  const rollNumber = String(formData.get('rollNumber') ?? '').trim().toUpperCase();
  const password = String(formData.get('password') ?? '');

  if (!rollNumber) return { status: 'error', message: 'Enter your roll number.' };
  if (!password) return { status: 'error', message: 'Enter your CampX password.' };

  const address = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const wait = Math.max(byRollNumber.retryAfter(rollNumber), byAddress.retryAfter(address));
  if (wait > 0) {
    after(() => recordPortalEvent({ kind: 'login_failed', detail: 'too-many-attempts (dontbunk)' }));
    return { status: 'error', message: waitMessage(wait) };
  }

  const log: CallTiming[] = [];
  let login: Awaited<ReturnType<typeof signIn>>;
  try {
    login = await signIn(rollNumber, password, log);
  } catch (error) {
    if (error instanceof PortalContractError) {
      console.error(`[portal] contract check failed: ${error.message}`);
      after(() => recordPortalEvent({ kind: 'contract', detail: `login: ${error.message}` }));
      return { status: 'maintenance' };
    }
    throw error;
  }
  if (!login.ok) {
    // The reason only (e.g. "wrong-password"), never the roll number.
    const reason = login.reason;
    after(() => recordPortalEvent({ kind: 'login_failed', detail: reason }));
    switch (login.reason) {
      case 'wrong-password':
        byRollNumber.fail(rollNumber);
        byAddress.fail(address);
        return { status: 'error', message: 'Wrong roll number or password.' };
      case 'rate-limited':
        return { status: 'error', message: 'CampX is limiting sign-ins right now. Wait a few minutes and try again.' };
      case 'portal-error':
        return { status: 'error', message: 'CampX is having trouble right now. Try again in a few minutes.' };
      case 'mfa-required':
        return { status: 'error', message: "This account has two-step verification (MFA) turned on. dontbunk doesn't support MFA accounts yet." };
      case 'network-error':
        return { status: 'error', message: "Couldn't reach the portal. Try again in a moment." };
    }
  }

  byRollNumber.clear(rollNumber);
  // If it can't be stored (no SESSION_SECRET), sign-in still works for this visit; they'll just be asked again next time.
  const session = { ...login.session, rollNumber };
  const kept = await storeSession(session);
  // Only when the student ticked the box, and only alongside a stored sign-in.
  if (kept && formData.get('remember') === '1' && (await startRemembering({ rollNumber, password }))) console.log('[portal] keep me signed in: on');
  else await endRemembering('turned_off');
  const state = await loadSyncState(session, log, kept);
  if (!kept) {
    // Nothing can use this sign-in again (it isn't stored anywhere), and log-out
    // won't find it later, so end it at CampX now instead of leaving it open.
    forgetSession(session);
    after(() => signOut(session));
  }
  return state;
}

type SignBackIn = { ok: true; session: PortalSession; log: CallTiming[] } | { ok: false; state: PortalSyncState };

const SIGN_IN_AGAIN = 'Your session expired. Sign in again.';

/**
 * CampX ended the sign-in; if the student chose "Keep me signed in", sign in to
 * CampX again with the saved details (see remember.ts, which first swaps the
 * saved sign-in's one-time token). If CampX refuses the details (say the
 * password was changed), they're forgotten, so a wrong password is never
 * retried. A throttle or an outage keeps them for the next visit.
 */
async function signBackIn(): Promise<SignBackIn> {
  const taken = await takeRememberedSignIn();
  if (taken.status === 'unavailable') {
    after(() => recordPortalEvent({ kind: 'login_failed', detail: 'auto sign-in: could not check the saved sign-in' }));
    return { ok: false, state: { status: 'error', message: 'Couldn’t sign you back in just now. Try again in a moment, or sign in below.', sessionExpired: true } };
  }
  if (taken.status === 'gone') {
    if (taken.why !== 'none') after(() => recordPortalEvent({ kind: 'login_failed', detail: `auto sign-in: saved sign-in ${taken.why}` }));
    const message = taken.why === 'reused' ? 'For your safety, dontbunk forgot your saved sign-in because an old copy of it was used. Sign in again.'
      : taken.why === 'expired' ? 'dontbunk keeps you signed in for 30 days at most. Sign in again.'
      : SIGN_IN_AGAIN;
    return { ok: false, state: { status: 'error', message, sessionExpired: true } };
  }
  const remembered = taken.signIn;
  const log: CallTiming[] = [];
  let login: Awaited<ReturnType<typeof signIn>>;
  try {
    login = await signIn(remembered.rollNumber, remembered.password, log);
  } catch (error) {
    if (error instanceof PortalContractError) {
      console.error(`[portal] contract check failed: ${error.message}`);
      after(() => recordPortalEvent({ kind: 'contract', detail: `auto sign-in: ${error.message}` }));
      return { ok: false, state: { status: 'maintenance' } };
    }
    throw error;
  }
  if (!login.ok) {
    const reason = login.reason;
    console.error(`[portal] could not sign back in automatically: ${reason}`);
    after(() => recordPortalEvent({ kind: 'login_failed', detail: `auto sign-in: ${reason}` }));
    if (reason === 'wrong-password' || reason === 'mfa-required') {
      await endRemembering(reason === 'wrong-password' ? 'password_refused' : 'mfa_required');
      await clearStoredSession();
      const message = reason === 'wrong-password'
        ? 'CampX didn’t accept your saved password (did you change it?), so dontbunk forgot it. Sign in again.'
        : 'CampX now asks your account for two-step verification, so dontbunk can’t keep you signed in. Sign in again.';
      return { ok: false, state: { status: 'error', message, sessionExpired: true } };
    }
    const message = reason === 'rate-limited' ? 'CampX is limiting sign-ins right now, so dontbunk couldn’t sign you back in. Try again in a few minutes.'
      : reason === 'portal-error' ? 'CampX is having trouble, so dontbunk couldn’t sign you back in. Try again in a few minutes.'
      : 'Couldn’t reach CampX to sign you back in. Try again in a moment.';
    return { ok: false, state: { status: 'error', message, timings: log, sessionExpired: true } };
  }
  console.log(`[portal] signed back in automatically (keep me signed in${taken.status === 'stale' ? ', second tab' : ''}).`);
  const session = { ...login.session, rollNumber: remembered.rollNumber };
  if (!(await storeSession(session))) {
    // Nothing would keep this sign-in, so don't leave it open at CampX.
    after(() => signOut(session));
    return { ok: false, state: { status: 'error', message: SIGN_IN_AGAIN, sessionExpired: true } };
  }
  return { ok: true, session, log };
}

/** Intent `resume`: the page found CampX had ended the sign-in, and the student chose to stay signed in. */
async function resumeSignIn(): Promise<PortalSyncState> {
  const again = await signBackIn();
  return again.ok ? loadSyncState(again.session, again.log) : again.state;
}

export type SubjectsState =
  | { status: 'ready'; subjects: PortalSubjectAttendance[] }
  | { status: 'slow' }
  /** `no-cookie`: this server never got the stored sign-in back; otherwise CampX itself refused the session. */
  | { status: 'expired'; why: 'no-cookie' | 'rejected' }
  | { status: 'maintenance' }
  | { status: 'error' };

/** Loads the per-subject summary on demand, with the signed-in student's stored session. */
export async function fetchSubjects(semNo: number): Promise<SubjectsState> {
  if (SITE_UNDER_MAINTENANCE) return { status: 'maintenance' };
  const stored = await readStoredSession();
  if (!stored) {
    console.error('[portal] signed out: no readable sign-in cookie for subjects (SESSION_SECRET unset or changed, or the browser did not send it).');
    after(() => recordPortalEvent({ kind: 'no_cookie' }));
    return { status: 'expired', why: 'no-cookie' };
  }
  return subjectsFor(stored, semNo, true);
}

/** `mayResume`: on an expired session, sign back in once with the kept details (if the student chose that) and try again. */
async function subjectsFor(stored: PortalSession, semNo: number, mayResume: boolean): Promise<SubjectsState> {
  try {
    return { status: 'ready', subjects: await cachedSubjects(stored, semNo) };
  } catch (error) {
    if (error instanceof PortalSlowError) {
      after(() => recordPortalEvent({ kind: 'slow', detail: error.message, session: stored }));
      return { status: 'slow' };
    }
    if (error instanceof PortalSessionExpiredError) {
      const remembered = mayResume && (await hasRememberedSignIn());
      console.error(`[portal] signed out: CampX returned 401 for ${error.endpoint} ${sessionAge(stored)}${remembered ? ', signing back in' : ''}.`);
      after(() => recordPortalEvent({ kind: 'expired', status: 401, endpoint: error.endpoint, session: stored, detail: remembered ? 'keep me signed in: signing back in' : undefined }));
      forgetSession(stored);
      if (remembered) {
        const again = await signBackIn();
        if (again.ok) return subjectsFor(again.session, semNo, false);
      }
      await clearStoredSession();
      return { status: 'expired', why: 'rejected' };
    }
    if (error instanceof PortalRefusedError) {
      // Not a sign-out: the session may be fine, so the stored sign-in stays.
      console.error(`[portal] kept sign-in: CampX returned 403 for ${error.endpoint} ${sessionAge(stored)}.`);
      after(() => recordPortalEvent({ kind: 'refused', status: 403, endpoint: error.endpoint, session: stored }));
      return { status: 'error' };
    }
    if (error instanceof PortalContractError) {
      console.error(`[portal] contract check failed: ${error.message}`);
      after(() => recordPortalEvent({ kind: 'contract', detail: error.message, session: stored }));
      return { status: 'maintenance' };
    }
    console.error(`[portal] subjects failed: ${describeError(error)}`);
    after(() => recordPortalEvent({ kind: 'portal_error', detail: `subjects: ${describeError(error)}`, session: stored }));
    return { status: 'error' };
  }
}
