import { afterEach, describe, expect, it, vi } from 'vitest';
import { recordPortalEvent } from './event-log';

describe('recordPortalEvent', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  const withSupabase = () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
    vi.stubEnv('VERCEL_ENV', '');
  };

  it('sends the cause, endpoint, status and session age, and nothing that identifies the student', async () => {
    withSupabase();
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const now = Date.UTC(2026, 11, 5, 10, 0);
    await recordPortalEvent({ kind: 'expired', status: 401, endpoint: 'GET /student-api/classroom-timetables', session: { cookie: 'secret', bearer: null, rollNumber: '24261A05A1', signedInAt: now - 7 * 60_000 } }, now);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://example.supabase.co/rest/v1/rpc/log_portal_event');
    const body = JSON.parse(init.body as string);
    expect(body).toEqual({ p_kind: 'expired', p_status: 401, p_endpoint: 'GET /student-api/classroom-timetables', p_age_min: 7, p_source: 'local', p_detail: 'no CampX expiry: signed in before it was kept' });
    expect(init.body).not.toContain('secret');
    expect(init.body).not.toContain('24261A05A1');
  });

  const jwt = (payload: object) => `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.sig`;

  it('says why the age is empty for a cookie stored before sign-in times were kept', async () => {
    withSupabase();
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    await recordPortalEvent({ kind: 'expired', status: 401, endpoint: 'GET /x', session: { cookie: 'campx_session_key=opaque', bearer: 'opaque' } });
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.p_age_min).toBeNull();
    expect(body.p_detail).toBe('no sign-in time: cookie stored before sign-in times were kept');
  });

  it("falls back to the token's own issue time, and notes its expiry, without sending the token", async () => {
    withSupabase();
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const now = Date.UTC(2026, 11, 5, 10, 0);
    const bearer = jwt({ sub: '24261A05A1', iat: (now - 90 * 60_000) / 1000, exp: (now - 30 * 60_000) / 1000 });
    await recordPortalEvent({ kind: 'expired', status: 401, endpoint: 'GET /x', session: { cookie: '', bearer } }, now);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(init.body as string);
    expect(body.p_age_min).toBe(90);
    expect(body.p_detail).toBe('age from token · token expired 30 min ago');
    expect(init.body).not.toContain(bearer);
    expect(init.body).not.toContain('24261A05A1');
  });

  it('prefers the stored sign-in time over the token', async () => {
    withSupabase();
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const now = Date.UTC(2026, 11, 5, 10, 0);
    const bearer = jwt({ iat: (now - 90 * 60_000) / 1000, exp: (now + 60 * 60_000) / 1000 });
    await recordPortalEvent({ kind: 'expired', status: 401, session: { cookie: '', bearer, signedInAt: now - 5 * 60_000 } }, now);
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.p_age_min).toBe(5);
    expect(body.p_detail).toBe('token expires in 60 min');
  });

  it("notes how long CampX gave the session and that it ran out, from the expiry kept at sign-in", async () => {
    withSupabase();
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const now = Date.UTC(2026, 11, 7, 2, 0);
    const signedInAt = now - 1724 * 60_000;
    await recordPortalEvent({ kind: 'expired', status: 401, session: { cookie: 'campx_session_key=opaque', bearer: null, signedInAt, expiresAt: signedInAt + 1440 * 60_000 } }, now);
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.p_age_min).toBe(1724);
    expect(body.p_detail).toBe("CampX gave it 1440 min · CampX's expiry passed 284 min ago");
  });

  it('says when CampX ended a session before its own expiry', async () => {
    withSupabase();
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const now = Date.UTC(2026, 11, 7, 2, 0);
    await recordPortalEvent({ kind: 'expired', status: 401, session: { cookie: 'x=1', bearer: null, signedInAt: now - 60 * 60_000, expiresAt: now + 23 * 60 * 60_000 } }, now);
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.p_detail).toBe("CampX gave it 1440 min · ended 1380 min before CampX's expiry");
  });

  it('cuts a long detail to what the table accepts', async () => {
    withSupabase();
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    await recordPortalEvent({ kind: 'server_error', detail: 'x'.repeat(1000) });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string).p_detail).toHaveLength(300);
  });

  it('never throws when the database is unreachable', async () => {
    withSupabase();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('fetch failed'); }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(recordPortalEvent({ kind: 'logout' })).resolves.toBeUndefined();
  });

  it('does nothing without the Supabase settings', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await recordPortalEvent({ kind: 'logout' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
