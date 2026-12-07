import { afterEach, describe, expect, it, vi } from 'vitest';
import { describeLifetime, endedAfterExpiry, expiredMessage, loadSubjects, parseExpiry, PortalRefusedError, PortalSessionExpiredError, resolveOwnSessions, sessionAge, sessionCookieExpiry, signIn, tokenTimes, type RawClassroomTimetableRow } from './campx-client';

describe('portal rejections', () => {
  afterEach(() => vi.unstubAllGlobals());
  const answer = (status: number) => vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status })));
  const session = { cookie: 'campx_session_key=x', bearer: null };

  it('treats a 401 as an expired session, naming the endpoint without its query', async () => {
    answer(401);
    const error = await loadSubjects(session, 4).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PortalSessionExpiredError);
    expect((error as PortalSessionExpiredError).endpoint).toBe('GET /student-api/student-attendance/my-all-semester-attendance');
  });

  it('treats a 403 as one refused request, not an expired session', async () => {
    answer(403);
    const error = await loadSubjects(session, 4).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PortalRefusedError);
    expect(error).not.toBeInstanceOf(PortalSessionExpiredError);
    expect((error as PortalRefusedError).endpoint).toBe('GET /student-api/student-attendance/my-all-semester-attendance');
  });
});

let nextSubject = 0;
const row = (partial: Partial<RawClassroomTimetableRow> & { batch?: string; graded?: 'present' | 'absent' }): RawClassroomTimetableRow => {
  const { batch, graded, ...rest } = partial;
  return {
    sessionDate: '2026-11-18',
    fromTime: '13:00:00',
    toTime: '15:00:00',
    periods: [5, 6],
    semNo: 3,
    isSuspended: false,
    completed: false,
    reason: null,
    remarks: null,
    subjectId: 1,
    subject: { name: 'Java Lab', subjectCode: 'JL' },
    faculties: [],
    groups: batch ? [{ id: ++nextSubject, name: batch }] : [],
    timetableSlot: { day: 'WEDNESDAY' },
    // The portal's flag is inverted: true means absent.
    studentAttendance: graded ? { status: graded === 'absent' } : null,
    ...rest,
  };
};

describe('resolveOwnSessions', () => {
  it('keeps a slot with one row as it is', () => {
    expect(resolveOwnSessions([row({})])).toHaveLength(1);
  });

  it('keeps the graded lab when two different labs share a slot', () => {
    const own = row({ subjectId: 1, batch: 'BATCH 1', graded: 'present' });
    const other = row({ subjectId: 2, subject: { name: 'Python Lab', subjectCode: 'PL' }, batch: 'BATCH 2' });
    const result = resolveOwnSessions([own, other]);
    expect(result.map((s) => s.subjectName)).toEqual(['Java Lab']);
    expect(result[0].attended).toBe(true);
  });

  it('keeps one row when the same subject is listed for both batches and one is graded', () => {
    const result = resolveOwnSessions([row({ batch: 'BATCH 1', graded: 'absent' }), row({ batch: 'BATCH 2' })]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ groupName: 'BATCH 1', attended: false });
  });

  it('keeps the student’s own batch for an upcoming same-subject slot, known from an earlier graded class', () => {
    const earlier = row({ sessionDate: '2026-11-11', subjectId: 9, subject: { name: 'Maths', subjectCode: 'M' }, batch: 'BATCH 2', graded: 'present' });
    const result = resolveOwnSessions([earlier, row({ batch: 'BATCH 1' }), row({ batch: 'BATCH 2' })]);
    const upcoming = result.filter((s) => s.date === '2026-11-18');
    expect(upcoming).toHaveLength(1);
    expect(upcoming[0].groupName).toBe('BATCH 2');
  });

  it('still keeps exactly one row for a same-subject slot with no evidence either way', () => {
    expect(resolveOwnSessions([row({ batch: 'BATCH 1' }), row({ batch: 'BATCH 2' })])).toHaveLength(1);
  });

  it('keeps both labs of a different-subject slot it cannot resolve, rather than guess', () => {
    const result = resolveOwnSessions([row({ subjectId: 1 }), row({ subjectId: 2, subject: { name: 'Python Lab', subjectCode: 'PL' } })]);
    expect(result).toHaveLength(2);
  });
});

describe('session age', () => {
  const jwt = (payload: object) => `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.sig`;
  const now = Date.UTC(2026, 11, 5, 10, 0);

  it('uses the stored sign-in time', () => {
    expect(sessionAge({ cookie: '', bearer: null, signedInAt: now - 4 * 60_000 }, now)).toBe('after 4 min');
  });

  it("reads iat and exp from a JWT bearer or cookie, and nothing else", () => {
    const token = jwt({ iat: 1_796_000_000, exp: 1_796_003_600, sub: 'someone' });
    expect(tokenTimes({ cookie: '', bearer: token })).toEqual({ issuedAt: 1_796_000_000_000, expiresAt: 1_796_003_600_000 });
    expect(tokenTimes({ cookie: `a=1; campx_session_key=${token}`, bearer: null })).toEqual({ issuedAt: 1_796_000_000_000, expiresAt: 1_796_003_600_000 });
  });

  it('falls back to the token, then says the age is unknown', () => {
    expect(sessionAge({ cookie: '', bearer: jwt({ iat: (now - 60 * 60_000) / 1000 }) }, now)).toBe('after 60 min');
    expect(tokenTimes({ cookie: 'campx_session_key=opaque', bearer: 'not.a-jwt' })).toEqual({});
    expect(sessionAge({ cookie: 'campx_session_key=opaque', bearer: null }, now)).toMatch(/^at an unknown age/);
  });
});

describe("CampX's session expiry", () => {
  const now = Date.UTC(2026, 11, 7, 2, 0);
  const inADay = now + 24 * 60 * 60_000;

  it('reads tokenExpiry as a date, a Unix time in s or ms, or a lifetime', () => {
    expect(parseExpiry(new Date(inADay).toISOString(), now)).toBe(inADay);
    expect(parseExpiry(inADay, now)).toBe(inADay);
    expect(parseExpiry(inADay / 1000, now)).toBe(inADay);
    expect(parseExpiry(String(inADay / 1000), now)).toBe(inADay);
    expect(parseExpiry(86_400, now)).toBe(inADay);
    expect(parseExpiry(86_400_000, now)).toBe(inADay);
  });

  it('ignores anything that is not a time in the next year', () => {
    for (const value of [undefined, null, '', 'soon', 0, -5, now - 1000, now + 500 * 24 * 60 * 60_000, {}, true]) expect(parseExpiry(value, now)).toBeUndefined();
  });

  it("reads the session cookie's Max-Age or Expires", () => {
    expect(sessionCookieExpiry(['campx_tenant=mgit; Path=/', 'campx_session_key=abc; Max-Age=86400; Path=/; HttpOnly'], now)).toBe(inADay);
    expect(sessionCookieExpiry([`campx_session_key=abc; Expires=${new Date(inADay).toUTCString()}; Path=/`], now)).toBe(inADay);
    expect(sessionCookieExpiry(['campx_session_key=abc; Path=/'], now)).toBeUndefined();
    expect(sessionCookieExpiry([], now)).toBeUndefined();
  });

  it('tells a session that ran out from one ended early, and explains it to the student', () => {
    const session = { cookie: 'campx_session_key=x', bearer: null, signedInAt: now - 29 * 60 * 60_000, expiresAt: now - 5 * 60 * 60_000 };
    expect(endedAfterExpiry(session, now)).toBe(true);
    expect(describeLifetime(session)).toBe('about 24 hours');
    expect(expiredMessage(session, now)).toBe('CampX ends every sign-in after about 24 hours, so yours has run out. Sign in again.');
    const early = { ...session, expiresAt: now + 60 * 60_000 };
    expect(endedAfterExpiry(early, now)).toBe(false);
    expect(expiredMessage(early, now)).toBe('Your session expired. Sign in again.');
    expect(expiredMessage({ cookie: 'x', bearer: null }, now)).toBe('Your session expired. Sign in again.');
  });

  describe('at sign-in', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    });
    const login = (body: object, setCookies: string[]) => {
      vi.useFakeTimers({ now, toFake: ['Date'] });
      const headers = new Headers({ 'content-type': 'application/json' });
      for (const cookie of setCookies) headers.append('set-cookie', cookie);
      vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status: 201, headers })));
      return signIn('24261A05A1', 'pw');
    };

    it("keeps CampX's tokenExpiry with the session", async () => {
      const result = await login({ session: { tokenExpiry: new Date(inADay).toISOString(), subDomain: 'mgit', institutionCode: 'mgit' }, isMfaRequired: false }, ['campx_session_key=abc; Path=/']);
      expect(result.ok && result.session).toMatchObject({ cookie: 'campx_session_key=abc', bearer: null, signedInAt: now, expiresAt: inADay });
    });

    it("falls back to the session cookie's expiry", async () => {
      const result = await login({ session: { tokenExpiry: 'unknown format' }, isMfaRequired: false }, ['campx_session_key=abc; Max-Age=86400; Path=/']);
      expect(result.ok && result.session.expiresAt).toBe(inADay);
    });

    it('still signs in when CampX gives no expiry', async () => {
      const result = await login({ session: {}, isMfaRequired: false }, ['campx_session_key=abc; Path=/']);
      expect(result.ok).toBe(true);
      expect(result.ok && 'expiresAt' in result.session).toBe(false);
    });
  });
});
