'use client';

import { startTransition, useActionState, useEffect, useState } from 'react';
import { actionFailureMessage } from '@/lib/action-errors';
import { syncFromPortal, type PortalSyncState } from './actions';
import { LoginCard } from './LoginCard';
import { MaintenanceNotice } from './MaintenanceNotice';
import { SignedInBar } from './SignedInBar';
import { SyncedResult } from './SyncedResult';

/**
 * Signs in once with portal credentials (the page then keeps you signed in, so
 * later visits open straight onto the result). Once signed in, everything is
 * computed from what the portal already knows — see SyncedResult.
 */
export function PortalSyncForm({ initialState, canRemember }: { initialState: PortalSyncState; /** Whether "Keep me signed in" can be offered (REMEMBER_SECRET is set). */ canRemember: boolean }) {
  const [state, formAction, pending] = useActionState(async (previous: PortalSyncState, formData: FormData): Promise<PortalSyncState> => {
    // A failed call (a tab from before a deploy, a dropped connection) becomes a message on the form instead of the error page.
    try {
      return await syncFromPortal(previous, formData);
    } catch (error) {
      return { status: 'error', message: actionFailureMessage(error) };
    }
  }, initialState);
  // Raised by something loaded later (the subjects list). Tied to the state it
  // happened in, so signing in again (a new state) clears it.
  const [lateIssue, setLateIssue] = useState<{ during: PortalSyncState; kind: 'no-cookie' | 'rejected' | 'maintenance' } | null>(null);
  const late = lateIssue?.during === state ? lateIssue.kind : null;

  // CampX ended the sign-in and the student chose to stay signed in: sign back in straight away.
  useEffect(() => {
    if (state.status !== 'resuming') return;
    const formData = new FormData();
    formData.set('intent', 'resume');
    startTransition(() => formAction(formData));
  }, [state, formAction]);

  if (state.status === 'resuming') {
    return (
      <section role="status" className="card animate-rise p-5 font-term text-[14px] text-muted phone:p-6">
        CampX signed you out, so dontbunk is signing you back in
        <i aria-hidden="true" className="ml-2 inline-flex gap-1 align-middle"><i className="dot-pulse" /><i className="dot-pulse" style={{ animationDelay: '.15s' }} /><i className="dot-pulse" style={{ animationDelay: '.3s' }} /></i>
      </section>
    );
  }

  if (state.status === 'maintenance' || late === 'maintenance') return <MaintenanceNotice />;

  if (state.status !== 'success' || late) {
    const error = late === 'rejected' ? 'CampX ended your session. Sign in again.'
      : late === 'no-cookie' ? 'dontbunk couldn’t find your sign-in on this device, so it asked you to sign in again. If this keeps happening, tap “Found a problem?” at the bottom of the page.'
      : state.status === 'error' ? state.message : null;
    return <LoginCard formAction={formAction} pending={pending} error={error} timings={state.status === 'error' ? state.timings : undefined} notice={state.status === 'idle' ? state.notice : null} canRemember={canRemember} />;
  }

  return (
    <div className="grid gap-5">
      <SignedInBar semester={state.data.currentSemNo} rollNumber={state.rollNumber} formAction={formAction} pending={pending} />
      <SyncedResult
        key={`${state.data.primaryAttendance.numberOfClasses}-${state.data.primaryAttendance.present}-${state.data.timetable.length}`}
        data={state.data}
        overrides={state.overrides}
        subjectsAvailable={state.kept}
        serverNow={state.serverNow}
        onLateIssue={(kind) => setLateIssue({ during: state, kind })}
      />
    </div>
  );
}
