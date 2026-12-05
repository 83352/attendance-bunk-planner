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
    expect(body).toEqual({ p_kind: 'expired', p_status: 401, p_endpoint: 'GET /student-api/classroom-timetables', p_age_min: 7, p_source: 'local', p_detail: null });
    expect(init.body).not.toContain('secret');
    expect(init.body).not.toContain('24261A05A1');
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
