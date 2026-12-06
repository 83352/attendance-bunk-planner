import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSubjects, PortalRefusedError, PortalSessionExpiredError, resolveOwnSessions, sessionAge, tokenTimes, type RawClassroomTimetableRow } from './campx-client';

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
