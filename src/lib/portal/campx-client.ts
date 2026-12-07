/**
 * A thin client for the CampX student portal's own (unofficial, undocumented)
 * API, confirmed against the real web client's own requests — field names
 * and values watched directly from the portal, not guessed.
 *
 * Security policy, non-negotiable:
 *   - The password passed to `signIn()` is used for exactly one request and is
 *     never logged or echoed back in any error. This client never stores it;
 *     only a student who ticks "Keep me signed in" has it kept, encrypted, in
 *     their own browser (see portal-sync/remember.ts).
 *   - What we keep so a student stays signed in is the portal's own session
 *     token (never the password), and only in that student's own browser, as
 *     an httpOnly cookie set by the server action — see portal-sync/actions.ts.
 *     "Log out" revokes it at the portal and deletes the cookie.
 */

import { checkCurrentSemester, checkPrimaryAttendance, checkSemesterSummary, checkTimetableRows, PortalContractError } from './contract';

const API_BASE = 'https://api.campx.in';
// This client is specific to MGIT's CampX workspace.
const PLAIN_HEADERS = {
  'x-tenant-id': 'mgit',
  'x-institution-code': 'mgit',
  'x-platform-id': 'campx',
};

/**
 * Logs each portal call's status and duration (and the portal's rate-limit
 * headroom) to the server console, so slow, failing or throttled calls can be
 * seen. On in development; in production set PORTAL_TIMING_LOG=1. Never logs
 * credentials, tokens or response bodies.
 */
const LOG_TIMING = process.env.NODE_ENV !== 'production' || ['1', 'true'].includes((process.env.PORTAL_TIMING_LOG ?? '').trim().toLowerCase());

/** One portal call's outcome, shown in the Data check panel so a slow or failing call can be spotted from the browser. */
export type CallTiming = { label: string; status: number | 'failed'; ms: number };

/** The portal didn't answer within the time we're willing to wait. */
export class PortalSlowError extends Error {}

/** Every portal call gets a ceiling so one hung call can't hold a whole page; the heavy per-subject call is given longer (see loadSubjects). */
const DEFAULT_TIMEOUT_MS = 15_000;

async function timedFetch(label: string, url: string, init?: RequestInit, log?: CallTiming[], timeoutMs = DEFAULT_TIMEOUT_MS): Promise<Response> {
  const started = performance.now();
  const elapsed = () => Math.round(performance.now() - started);
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    log?.push({ label, status: res.status, ms: elapsed() });
    if (LOG_TIMING) console.log(`[campx] ${label} -> ${res.status} in ${elapsed()}ms (rate limit left: ${res.headers.get('x-ratelimit-remaining') ?? 'n/a'})`);
    return res;
  } catch (error) {
    log?.push({ label, status: 'failed', ms: elapsed() });
    if (LOG_TIMING) console.log(`[campx] ${label} FAILED after ${elapsed()}ms (${error instanceof Error ? error.name : 'error'})`);
    if (error instanceof Error && error.name === 'TimeoutError') throw new PortalSlowError(`${label} took longer than ${timeoutMs / 1000}s.`);
    throw error;
  }
}

export type PortalSubjectAttendance = {
  subjectName: string;
  numberOfClasses: number;
  present: number;
  absent: number;
  percentage: number;
};

export type PortalSemesterSummary = {
  currentSemNo: number;
  classAverage: number;
  overallAttendance: string;
  subjects: PortalSubjectAttendance[];
};

export type PortalPrimaryAttendance = {
  numberOfClasses: number;
  present: number;
  absent: number;
  totalSessionsIncludingActivity: number;
  percentage: number;
};


export type PortalLoginFailure =
  | { ok: false; reason: 'wrong-password' }
  | { ok: false; reason: 'mfa-required' }
  | { ok: false; reason: 'rate-limited' }
  | { ok: false; reason: 'portal-error' }
  | { ok: false; reason: 'network-error'; message: string };

/** What the portal hands back at login — enough to make further requests as the student, but not their password. */
export type PortalSession = {
  cookie: string;
  bearer: string | null;
  /** Who is signed in, kept with the session so it can be shown after a reload. */
  rollNumber?: string;
  /** When CampX issued the session (ms), so a rejection can be logged with the session's age. */
  signedInAt?: number;
  /** When CampX said at sign-in that the session ends (ms): the login's `session.tokenExpiry`, or the session cookie's own expiry. */
  expiresAt?: number;
};

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/**
 * Reads CampX's `tokenExpiry` as a time (ms). Its format isn't documented, so
 * this accepts a date string, a Unix time in seconds or milliseconds, or a
 * lifetime in seconds or milliseconds counted from `now`. Anything that doesn't
 * land in the next year is ignored rather than trusted.
 */
export function parseExpiry(value: unknown, now = Date.now()): number | undefined {
  let at: number | undefined;
  const number = typeof value === 'number' ? value : typeof value === 'string' && /^\d+(\.\d+)?$/.test(value.trim()) ? Number(value) : undefined;
  if (number !== undefined && Number.isFinite(number) && number > 0) {
    if (number >= 1e11) at = number; // Unix time in ms
    else if (number >= 1e9) at = number * 1000; // Unix time in seconds
    else if (number <= 400 * 86_400) at = now + number * 1000; // a lifetime in seconds
    else at = now + number; // a lifetime in ms
  } else if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) at = parsed;
  }
  return at !== undefined && at > now && at <= now + 400 * DAY ? Math.round(at) : undefined;
}

/** The session cookie's own expiry (ms), from its Max-Age or Expires attribute, when CampX sets one. */
export function sessionCookieExpiry(setCookies: string[], now = Date.now()): number | undefined {
  const entry = setCookies.find((cookie) => cookie.trim().startsWith('campx_session_key='));
  if (!entry) return undefined;
  const attributes = new Map(entry.split(';').slice(1).map((part) => {
    const at = part.indexOf('=');
    return at === -1 ? [part.trim().toLowerCase(), ''] : [part.slice(0, at).trim().toLowerCase(), part.slice(at + 1).trim()];
  }));
  const maxAge = Number(attributes.get('max-age'));
  if (attributes.has('max-age') && Number.isFinite(maxAge) && maxAge > 0) return parseExpiry(maxAge, now);
  return attributes.has('expires') ? parseExpiry(attributes.get('expires'), now) : undefined;
}

/** When the session ends (ms): what CampX said at sign-in, or else the token's own expiry. */
export function expiresAt(session: PortalSession): number | undefined {
  return session.expiresAt ?? tokenTimes(session).expiresAt;
}

/**
 * Whether CampX turned the session down after the time it gave at sign-in (it
 * simply ran out) or before it (ended early, e.g. by a sign-in elsewhere).
 * `undefined` when no expiry is known.
 */
export function endedAfterExpiry(session: PortalSession, now = Date.now()): boolean | undefined {
  const at = expiresAt(session);
  return at === undefined ? undefined : now >= at;
}

/**
 * What a student is told when CampX turns their stored sign-in down. When it
 * ran out at the time CampX gave, say how long CampX keeps a sign-in, so being
 * asked again a day later doesn't look like a dontbunk bug.
 */
export function expiredMessage(session: PortalSession, now = Date.now()): string {
  const lifetime = describeLifetime(session);
  return endedAfterExpiry(session, now) && lifetime
    ? `CampX ends every sign-in after ${lifetime}, so yours has run out. Sign in again.`
    : 'Your session expired. Sign in again.';
}

/** "about 24 hours", for telling students how long a CampX sign-in lasts. */
export function describeLifetime(session: PortalSession): string | undefined {
  const at = expiresAt(session);
  const from = issuedAt(session);
  if (at === undefined || from === undefined || at <= from) return undefined;
  const hours = Math.round((at - from) / (60 * MINUTE));
  if (hours < 1) return `${Math.max(1, Math.round((at - from) / MINUTE))} minutes`;
  return hours === 1 ? 'about an hour' : hours % 24 === 0 && hours > 24 ? `${hours / 24} days` : `about ${hours} hours`;
}

/**
 * The issue and expiry times (ms) written inside the portal's token, when the
 * token is a JWT (the bearer, or a cookie value). Only these two numbers are
 * read: nothing else in the token is looked at, kept or logged.
 */
export function tokenTimes(session: PortalSession): { issuedAt?: number; expiresAt?: number } {
  const candidates = [session.bearer, ...session.cookie.split(';').map((pair) => pair.slice(pair.indexOf('=') + 1).trim())];
  for (const token of candidates) {
    const parts = token?.split('.');
    if (parts?.length !== 3) continue;
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as Record<string, unknown>;
      const iat = typeof payload.iat === 'number' ? payload.iat * 1000 : undefined;
      const exp = typeof payload.exp === 'number' ? payload.exp * 1000 : undefined;
      if (iat !== undefined || exp !== undefined) return { issuedAt: iat, expiresAt: exp };
    } catch { /* not a JWT */ }
  }
  return {};
}

/**
 * When the session was issued (ms). Sign-ins since Dec 4 2026 carry their own
 * `signedInAt`; a cookie stored before then has none, so fall back to the
 * token's own issue time if it has one.
 */
export function issuedAt(session: PortalSession): number | undefined {
  return session.signedInAt ?? tokenTimes(session).issuedAt;
}

/** How long ago the session was issued, for logs: "after 4 min". */
export function sessionAge(session: PortalSession, now = Date.now()): string {
  const at = issuedAt(session);
  return at ? `after ${Math.round((now - at) / 60_000)} min` : 'at an unknown age (stored before sign-in times were kept)';
}

/** CampX answered 401: it no longer accepts this session (expired, or logged out elsewhere). `endpoint` names the call, e.g. "GET /student-api/classroom-timetables". */
export class PortalSessionExpiredError extends Error {
  constructor(readonly endpoint: string) {
    super(`CampX returned 401 for ${endpoint}.`);
  }
}

/**
 * CampX answered 403: it refused this one request. That says nothing about the
 * session as a whole, so the student is not signed out for it.
 */
export class PortalRefusedError extends Error {
  constructor(readonly endpoint: string) {
    super(`CampX returned 403 for ${endpoint}.`);
  }
}

function cookiesFrom(headers: Headers): string {
  const raw = typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [];
  return raw.map((entry) => entry.split(';')[0]).join('; ');
}

function findToken(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const session = (body as Record<string, unknown>).session;
  if (session && typeof session === 'object' && typeof (session as Record<string, unknown>).token === 'string') {
    return (session as Record<string, unknown>).token as string;
  }
  return null;
}

/** `session.tokenExpiry` from the login response, as sent (format undocumented; see parseExpiry). */
function findTokenExpiry(body: unknown): unknown {
  if (!body || typeof body !== 'object') return undefined;
  const session = (body as Record<string, unknown>).session;
  return session && typeof session === 'object' ? (session as Record<string, unknown>).tokenExpiry : undefined;
}

function authHeaders(session: PortalSession): Record<string, string> {
  return {
    ...PLAIN_HEADERS,
    ...(session.cookie ? { Cookie: session.cookie } : {}),
    ...(session.bearer ? { Authorization: `Bearer ${session.bearer}` } : {}),
  };
}

export async function signIn(rollNumber: string, password: string, log?: CallTiming[]): Promise<{ ok: true; session: PortalSession } | PortalLoginFailure> {
  let res: Response;
  try {
    res = await timedFetch('POST login', `${API_BASE}/auth-server/auth-v2/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...PLAIN_HEADERS },
      // Shape confirmed by watching the real client's own login request.
      body: JSON.stringify({
        loginId: rollNumber,
        password,
        deviceType: 'browser',
        clientName: 'unknown',
        os: 'unknown',
        osVersion: 'unknown',
        latitude: null,
        longitude: null,
        tokenType: 'WEB',
        loginType: 'USER',
      }),
    }, log);
  } catch (err) {
    return { ok: false, reason: 'network-error', message: err instanceof Error ? err.message : 'Could not reach the portal.' };
  }

  // Only the statuses a bad login really produces count as a wrong password;
  // a throttle or an outage must not tell students their password is wrong.
  if (res.status === 429) return { ok: false, reason: 'rate-limited' };
  if (res.status >= 500) return { ok: false, reason: 'portal-error' };
  if (res.status >= 400) return { ok: false, reason: 'wrong-password' };

  let body: unknown = null;
  try { body = await res.json(); } catch { /* no body */ }

  const now = Date.now();
  const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  const tokenExpiry = findTokenExpiry(body);
  const expiry = parseExpiry(tokenExpiry, now) ?? sessionCookieExpiry(setCookies, now);
  const session: PortalSession = { cookie: cookiesFrom(res.headers), bearer: findToken(body), signedInAt: now, ...(expiry !== undefined ? { expiresAt: expiry } : {}) };
  // Field names only, never values: shows whether CampX sends anything to renew or time a session with.
  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>;
    const inner = record.session && typeof record.session === 'object' ? Object.keys(record.session as object) : [];
    console.log(`[campx] login response fields: ${Object.keys(record).join(', ')}; session fields: ${inner.join(', ') || 'none'}; cookies: ${setCookies.map((c) => c.split('=')[0]).join(', ') || 'none'}`);
  }
  // How long CampX keeps this sign-in: a length of time only, never the token.
  console.log(expiry !== undefined
    ? `[campx] CampX session lasts ${Math.round((expiry - now) / MINUTE)} min (from ${parseExpiry(tokenExpiry, now) !== undefined ? 'tokenExpiry' : 'the session cookie'})`
    : `[campx] no readable session expiry (tokenExpiry is ${tokenExpiry === undefined ? 'missing' : typeof tokenExpiry})`);

  if (body && typeof body === 'object' && (body as Record<string, unknown>).isMfaRequired) {
    // The portal still hands back a session here, but a second step (OTP
    // etc.) is needed before it's actually usable, which we don't support.
    await signOut(session);
    return { ok: false, reason: 'mfa-required' };
  }

  // A successful login that hands back nothing to sign later requests with means the login flow changed.
  if (!session.cookie && !session.bearer) throw new PortalContractError('login gave neither a session cookie nor a token');

  return { ok: true, session };
}

export async function signOut(session: PortalSession): Promise<void> {
  const headers = authHeaders(session);
  for (const path of ['/auth-server/auth-v2/logout', '/auth-server/auth/logout']) {
    try { await timedFetch(`POST ${path}`, `${API_BASE}${path}`, { method: 'POST', headers }); } catch { /* best-effort cleanup */ }
  }
}

/**
 * Fetches and validates one endpoint. `check` throws `PortalContractError` when
 * the response isn't the shape dontbunk was built for; an endpoint that has
 * gone (404/405/410) or a body that isn't JSON counts as the same thing.
 */
async function getJson<T>(session: PortalSession, path: string, check: (body: unknown) => T, log?: CallTiming[], timeoutMs?: number): Promise<T> {
  const endpoint = `GET ${path.split('?')[0]}`;
  const res = await timedFetch(endpoint, `${API_BASE}${path}`, { headers: authHeaders(session) }, log, timeoutMs);
  if (res.status === 401) throw new PortalSessionExpiredError(endpoint);
  if (res.status === 403) throw new PortalRefusedError(endpoint);
  if (res.status === 404 || res.status === 405 || res.status === 410) throw new PortalContractError(`${path.split('?')[0]} no longer exists (status ${res.status})`);
  if (!res.ok) throw new Error(`Portal request to ${path} failed with status ${res.status}.`);
  let body: unknown;
  try { body = await res.json(); } catch { throw new PortalContractError(`${path.split('?')[0]} did not return JSON`); }
  return check(body);
}

/**
 * One row from `classroom-timetables` — this is the *classroom's* full
 * schedule, not the student's own: when two labs run at the same time for
 * two half-section batches, both rows are present here. `studentAttendance`
 * is how we tell which one is actually this student's (see
 * `resolveOwnSessions` below); it's confirmed only non-null on the row that
 * belongs to them, for any session that's already happened.
 */
export type RawClassroomTimetableRow = {
  sessionDate: string; // YYYY-MM-DD
  fromTime: string; // HH:MM:SS
  toTime: string;
  periods: number[];
  semNo: number;
  isSuspended: boolean;
  completed: boolean;
  reason: string | null;
  remarks: string | null;
  subjectId: number;
  subject: { name: string; subjectCode: string };
  faculties: { fullName: string }[];
  groups: { id: number; name: string }[];
  timetableSlot: { day: string };
  /** `status: true` means ABSENT, `false` means PRESENT — inverted from what the name suggests. See `resolveOwnSessions`. */
  studentAttendance: { status: boolean } | null;
};

/** One class session, already resolved to this student (no other batch's concurrent lab). */
export type PortalTimetableSession = {
  date: string;
  day: string;
  fromTime: string;
  toTime: string;
  periods: number[];
  subjectName: string;
  subjectCode: string;
  facultyNames: string[];
  groupName: string | null;
  isSuspended: boolean;
  completed: boolean;
  /** Present/absent for this session, if the portal has already recorded it. */
  attended: boolean | null;
  /** Built from the hand-entered calendar patches, not read from the portal (see `patchedTimetable`). */
  synthetic?: boolean;
};

/**
 * Drops the "other half's" row wherever two sessions share a date and start
 * time (the split-lab case: half the section in one lab, half in another).
 * A subject is classified as "mine" if ANY of its sessions anywhere this
 * semester has a recorded `studentAttendance` — batch assignment is stable
 * for the whole semester, so one real record is enough to resolve the rest,
 * including sessions that haven't happened yet. If neither side of a pair
 * has happened yet (so there's no evidence either way), both are kept rather
 * than silently dropping one — that's the one case this can't resolve from
 * data alone.
 */
export function resolveOwnSessions(rows: RawClassroomTimetableRow[]): PortalTimetableSession[] {
  const mineSubjectIds = new Set(rows.filter((r) => r.studentAttendance !== null).map((r) => r.subjectId));
  // Matched by NAME, not id: the portal gives each subject's lab its own
  // group ids ("BATCH 2" is 536 for one lab and 540 for another), so an id
  // learned from one lab says nothing about the next. The name is what repeats.
  const myGroupNames = new Set(rows.filter((r) => r.studentAttendance !== null).flatMap((r) => r.groups.map((g) => g.name)));

  const byKey = new Map<string, RawClassroomTimetableRow[]>();
  for (const row of rows) {
    const key = `${row.sessionDate}|${row.fromTime}`;
    const list = byKey.get(key) ?? [];
    list.push(row);
    byKey.set(key, list);
  }

  const toSession = (r: RawClassroomTimetableRow): PortalTimetableSession => ({
    date: r.sessionDate,
    day: r.timetableSlot.day,
    fromTime: r.fromTime,
    toTime: r.toTime,
    periods: r.periods,
    subjectName: r.subject.name,
    subjectCode: r.subject.subjectCode,
    facultyNames: r.faculties.map((f) => f.fullName),
    groupName: r.groups[0]?.name ?? null,
    isSuspended: r.isSuspended,
    completed: r.completed,
    // Counter-intuitive, verified against every subject's real present/total
    // counts: studentAttendance.status is true for an ABSENCE, false for a
    // PRESENT session — the opposite of what the name suggests.
    attended: r.studentAttendance ? !r.studentAttendance.status : null,
  });

  const result: PortalTimetableSession[] = [];
  for (const group of byKey.values()) {
    if (group.length === 1) {
      result.push(toSession(group[0]));
      continue;
    }
    // Strongest evidence first: a recorded attendance on this very row. Then
    // batch (group) membership, which stays correct even when both labs are
    // "mine" at different times (batches swap labs week to week, so the
    // subject alone can't tell them apart). Subject is the last resort.
    const graded = group.filter((r) => r.studentAttendance !== null);
    const byGroup = group.filter((r) => r.groups.some((g) => myGroupNames.has(g.name)));
    const bySubject = group.filter((r) => mineSubjectIds.has(r.subjectId));
    const resolved = [graded, byGroup, bySubject].find((candidates) => candidates.length > 0 && candidates.length < group.length) ?? group;
    // Rows left for the same subject at the same time are one class listed once
    // per batch (both halves in the same lab subject, different rooms). A student
    // sits only one of them, so keep one, or its periods count twice and the
    // other batch's unmarked row is asked about. `resolved` keeps the evidence
    // order of `group`, so prefer a graded row, then one in the student's batch.
    const rank = (r: RawClassroomTimetableRow) => (r.studentAttendance !== null ? 0 : r.groups.some((g) => myGroupNames.has(g.name)) ? 1 : 2);
    const bestPerSubject = new Map<number, RawClassroomTimetableRow>();
    for (const row of resolved) {
      const kept = bestPerSubject.get(row.subjectId);
      if (!kept || rank(row) < rank(kept)) bestPerSubject.set(row.subjectId, row);
    }
    result.push(...[...bestPerSubject.values()].map(toSession));
  }
  return result.sort((a, b) => (a.date + a.fromTime).localeCompare(b.date + b.fromTime));
}

export type PortalSyncResult = {
  /** The student's actual current semester, read from the portal — never guessed or hand-typed. */
  currentSemNo: number;
  primaryAttendance: PortalPrimaryAttendance;
  /** This semester's sessions only, already resolved to this student (see resolveOwnSessions). */
  timetable: PortalTimetableSession[];
  /** How long each portal call took on the server, in the order they finished (for the Data check panel). */
  callTimings: CallTiming[];
  /** When CampX was read (ms since epoch). A cached copy keeps the time it was first read. */
  fetchedAt: number;
};

/**
 * The student's current semester. Never asked for or guessed:
 * `my-all-semester-attendance` reports the real `currentSemNo` regardless of
 * which semNo the query asks for, so a cheap call (semNo=1, which always exists)
 * finds it.
 */
export async function loadCurrentSemester(session: PortalSession, log: CallTiming[] = []): Promise<number> {
  const probe = await getJson(session, '/student-api/student-attendance/my-all-semester-attendance?semNo=1', (body) => checkCurrentSemester(body), log);
  return probe.currentSemNo;
}

/**
 * Fetches what the result needs, using an already-signed-in session (throws
 * `PortalSessionExpiredError` if the portal rejects it with a 401,
 * `PortalRefusedError` for a 403 on one call, `PortalSlowError` if it
 * doesn't answer in time). Pass `semNo` when it's already known to skip the
 * lookup (see portal-cache.ts). The heavy per-subject summary and the day-by-day
 * attendance are deliberately not fetched here: they were by far the slowest
 * calls and nothing on the first screen needs them (see `loadSubjects`).
 */
export async function loadPortalData(session: PortalSession, log: CallTiming[] = [], knownSemNo?: number): Promise<PortalSyncResult> {
  const semNo = knownSemNo ?? (await loadCurrentSemester(session, log));

  const [primaryAttendance, timetableRows] = await Promise.all([
    getJson(session, `/student-api/student-attendance/my-secondary-attendance?semNo=${semNo}`, (body) => checkPrimaryAttendance(body), log),
    // The classroom's full multi-semester timetable in one call, filtered
    // to this semester, then resolved down to this student's own sessions.
    getJson(session, '/student-api/classroom-timetables', (body) => checkTimetableRows(body) as RawClassroomTimetableRow[], log),
  ]);

  const timetable = resolveOwnSessions(timetableRows.filter((row) => row.semNo === semNo));

  return { currentSemNo: semNo, primaryAttendance, timetable, callTimings: log, fetchedAt: Date.now() };
}

/** Longest we wait for the per-subject summary: it has been taking 30-90 s on the portal's side. */
const SUBJECTS_TIMEOUT_MS = 50_000;

/** Per-subject attendance for the semester. Slow on the portal's side, so it's loaded on demand, never with the first screen. */
export async function loadSubjects(session: PortalSession, semNo: number, log: CallTiming[] = []): Promise<PortalSubjectAttendance[]> {
  const summary = await getJson(session, `/student-api/student-attendance/my-all-semester-attendance?semNo=${semNo}`, (body) => checkSemesterSummary(body), log, SUBJECTS_TIMEOUT_MS);
  return summary.subjects;
}
