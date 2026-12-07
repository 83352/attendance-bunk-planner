import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A stand-in for Next's request cookies: what the browser sent, plus what the server set or deleted.
const jar = new Map<string, string>();
const setCalls: { name: string; value: string; options: Record<string, unknown> }[] = [];
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string, options: Record<string, unknown>) => {
      setCalls.push({ name, value, options });
      jar.set(name, value);
    },
    delete: ({ name }: { name: string }) => jar.delete(name),
  }),
}));

const { decryptRemembered, encryptRemembered, endRemembering, hashToken, hasRememberedSignIn, startRemembering, takeRememberedSignIn, canRemember } = await import('./remember');

const keyFor = (secret: string) => createHash('sha256').update(`dontbunk-remember\n${secret}`).digest();
const signIn = { rollNumber: '24261A05A1', password: 'hunter2' };

type Call = { name: string; args: Record<string, unknown> };
let calls: Call[];
let answer: (call: Call) => Response;

beforeEach(() => {
  jar.clear();
  setCalls.length = 0;
  calls = [];
  vi.stubEnv('REMEMBER_SECRET', 'test-remember-secret');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
  answer = () => new Response(null, { status: 204 });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const call = { name: url.split('/rpc/')[1], args: JSON.parse(init.body as string) };
    calls.push(call);
    return answer(call);
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const json = (value: unknown) => new Response(JSON.stringify(value), { status: 200 });
const inThirtyDays = () => new Date(Date.now() + 30 * 24 * 60 * 60_000).toISOString();

describe('the saved sign-in cookie', () => {
  it('round-trips, and never shows the password', () => {
    const value = { v: 2 as const, kv: 'abc', f: 'id', t: 'token', x: 1, r: signIn.rollNumber, p: signIn.password };
    const raw = encryptRemembered(value, keyFor('a'));
    expect(decryptRemembered(raw, keyFor('a'))).toEqual(value);
    expect(Buffer.from(raw, 'base64url').toString('utf8')).not.toContain('hunter2');
  });

  it('is unreadable with another key or once tampered with', () => {
    const raw = encryptRemembered({ v: 2, kv: 'abc', f: 'id', t: 'token', x: 1, r: 'r', p: 'p' }, keyFor('a'));
    expect(decryptRemembered(raw, keyFor('b'))).toBeNull();
    const bytes = Buffer.from(raw, 'base64url');
    bytes[bytes.length - 1] ^= 1;
    expect(decryptRemembered(bytes.toString('base64url'), keyFor('a'))).toBeNull();
    expect(decryptRemembered('', keyFor('a'))).toBeNull();
  });

  it('is not offered without its key or without Supabase', () => {
    expect(canRemember()).toBe(true);
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('REMEMBER_SECRET', '');
    expect(canRemember()).toBe(false);
    vi.stubEnv('REMEMBER_SECRET', 'x');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    expect(canRemember()).toBe(false);
  });
});

describe('keep me signed in', () => {
  const start = async () => {
    answer = (call) => (call.name === 'remember_start' ? json(inThirtyDays()) : new Response(null, { status: 204 }));
    expect(await startRemembering(signIn)).toBe(true);
    return decryptRemembered(jar.get('dontbunk_remember')!, keyFor('test-remember-secret'))!;
  };

  it('starts a 30-day saved sign-in in an httpOnly cookie, sending only a token hash to the database', async () => {
    const saved = await start();
    const started = calls.find((call) => call.name === 'remember_start')!;
    expect(started.args).toEqual({ p_id: saved.f, p_token_hash: hashToken(saved.t), p_key_version: saved.kv });
    expect(JSON.stringify(calls)).not.toContain('hunter2');
    expect(JSON.stringify(calls)).not.toContain('24261A05A1');
    const cookie = setCalls.at(-1)!;
    expect(cookie.options).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/portal-sync' });
    expect(cookie.options.maxAge).toBeGreaterThan(29 * 24 * 60 * 60);
    expect(cookie.options.maxAge).toBeLessThanOrEqual(30 * 24 * 60 * 60);
    expect(await hasRememberedSignIn()).toBe(true);
  });

  it('saves nothing when the database cannot record it', async () => {
    answer = () => new Response('nope', { status: 500 });
    expect(await startRemembering(signIn)).toBe(false);
    expect(jar.has('dontbunk_remember')).toBe(false);
  });

  it('swaps the one-time token on every automatic sign-in, keeping the same 30-day end', async () => {
    const before = await start();
    answer = (call) => (call.name === 'remember_rotate' ? json('rotated') : new Response(null, { status: 204 }));
    expect(await takeRememberedSignIn()).toEqual({ status: 'ready', signIn });
    const rotate = calls.find((call) => call.name === 'remember_rotate')!;
    const after = decryptRemembered(jar.get('dontbunk_remember')!, keyFor('test-remember-secret'))!;
    expect(rotate.args).toEqual({ p_id: before.f, p_token_hash: hashToken(before.t), p_new_token_hash: hashToken(after.t), p_key_version: before.kv });
    expect(after.t).not.toBe(before.t);
    expect(after.x).toBe(before.x);
  });

  it('forgets the saved sign-in when an old token comes back', async () => {
    await start();
    answer = () => json('reused');
    expect(await takeRememberedSignIn()).toEqual({ status: 'gone', why: 'reused' });
    expect(jar.has('dontbunk_remember')).toBe(false);
  });

  it('lets a second tab through without changing the cookie', async () => {
    await start();
    const cookie = jar.get('dontbunk_remember');
    answer = () => json('stale');
    expect(await takeRememberedSignIn()).toEqual({ status: 'stale', signIn });
    expect(jar.get('dontbunk_remember')).toBe(cookie);
  });

  it('keeps the cookie when the database cannot be reached', async () => {
    await start();
    answer = () => new Response('down', { status: 503 });
    expect(await takeRememberedSignIn()).toEqual({ status: 'unavailable' });
    expect(jar.has('dontbunk_remember')).toBe(true);
  });

  it('drops a cookie made with an older key without asking the database', async () => {
    await start();
    vi.stubEnv('REMEMBER_SECRET', 'a-new-secret');
    calls = [];
    expect(await takeRememberedSignIn()).toEqual({ status: 'gone', why: 'key_changed' });
    expect(calls).toEqual([]);
    expect(jar.has('dontbunk_remember')).toBe(false);
  });

  it('revokes the saved sign-in on log out and deletes the cookie', async () => {
    const saved = await start();
    await endRemembering('logout');
    expect(calls.at(-1)).toEqual({ name: 'remember_end', args: { p_id: saved.f, p_token_hash: hashToken(saved.t), p_reason: 'logout' } });
    expect(jar.has('dontbunk_remember')).toBe(false);
  });

  it('has nothing to take without a cookie', async () => {
    expect(await takeRememberedSignIn()).toEqual({ status: 'gone', why: 'none' });
    expect(await hasRememberedSignIn()).toBe(false);
  });
});
