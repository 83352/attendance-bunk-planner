import { tokenTimes, type PortalSession } from './campx-client';

/**
 * Records why a student was signed out (or kept signed in after a 403) in the
 * `portal_events` table in Supabase, so the causes can be counted later; Vercel
 * keeps its own logs for only an hour. Only the cause, CampX endpoint path,
 * status and session age are sent: never roll numbers, tokens or attendance.
 *
 * Best-effort: never throws and gives up after 3 s, so a slow or paused
 * database can't hold up a page. Does nothing without the Supabase settings.
 */
export type PortalEvent = {
  kind: 'expired' | 'refused' | 'logout' | 'no_cookie' | 'slow' | 'contract' | 'portal_error' | 'login_failed' | 'server_error';
  status?: number;
  endpoint?: string;
  /** The reason, e.g. "wrong-password" or an error's name and message. Cut to 300 characters. */
  detail?: string;
  session?: PortalSession;
};

/** "TypeError: fetch failed" for an error, for `detail`. */
export function describeError(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

function source(): string {
  const env = process.env.VERCEL_ENV;
  if (!env) return 'local';
  const sha = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7);
  return sha ? `${env}:${sha}` : env;
}

/**
 * Where the session age came from, and the token's expiry if it has one, so a
 * row says why `age_min` is empty and whether CampX ended the session before
 * or after its token ran out (expired on time, or ended early by something
 * like a sign-in elsewhere).
 */
function sessionNotes(session: PortalSession, now: number): { issuedAt?: number; notes: string[] } {
  const token = tokenTimes(session);
  const notes: string[] = [];
  let at = session.signedInAt;
  if (at === undefined && token.issuedAt !== undefined) {
    at = token.issuedAt;
    notes.push('age from token');
  }
  if (at === undefined) notes.push('no sign-in time: cookie stored before sign-in times were kept');
  if (session.expiresAt !== undefined) {
    // What CampX said at sign-in: tells a session that simply ran out from one ended early (e.g. by a sign-in elsewhere).
    const minutes = Math.round((session.expiresAt - now) / 60_000);
    if (at !== undefined) notes.push(`CampX gave it ${Math.round((session.expiresAt - at) / 60_000)} min`);
    notes.push(minutes > 0 ? `ended ${minutes} min before CampX's expiry` : `CampX's expiry passed ${-minutes} min ago`);
  } else if (token.expiresAt !== undefined) {
    const minutes = Math.round((token.expiresAt - now) / 60_000);
    notes.push(minutes >= 0 ? `token expires in ${minutes} min` : `token expired ${-minutes} min ago`);
  } else if (session.signedInAt !== undefined) {
    notes.push('no CampX expiry: signed in before it was kept');
  }
  return { issuedAt: at, notes };
}

export async function recordPortalEvent(event: PortalEvent, now = Date.now()): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return;
  const notes: { issuedAt?: number; notes: string[] } = event.session ? sessionNotes(event.session, now) : { notes: [] };
  const ageFrom = notes.issuedAt;
  const detail = [event.detail, ...notes.notes].filter(Boolean).join(' · ');
  try {
    const res = await fetch(`${url}/rest/v1/rpc/log_portal_event`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_kind: event.kind,
        p_status: event.status ?? null,
        p_endpoint: event.endpoint ?? null,
        p_age_min: ageFrom ? Math.max(0, Math.round((now - ageFrom) / 60_000)) : null,
        p_source: source(),
        p_detail: detail ? detail.slice(0, 300) : null,
      }),
      signal: AbortSignal.timeout(3_000),
    });
    if (!res.ok) console.error(`[events] could not record ${event.kind}: status ${res.status}`);
  } catch (error) {
    console.error(`[events] could not record ${event.kind}: ${error instanceof Error ? error.name : 'error'}`);
  }
}
