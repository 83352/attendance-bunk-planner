import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { cookies } from 'next/headers';

/**
 * "Keep me signed in", ticked by default; the student can untick it. CampX ends every
 * sign-in after about a day and offers no way to renew one, so the only way to
 * keep a student signed in is to sign in to CampX again for them. For that, and
 * only when they opt in, their roll number and CampX password are kept:
 *
 *   - encrypted (AES-256-GCM) with a key from REMEMBER_SECRET, a server-only
 *     setting kept apart from SESSION_SECRET, so the cookie alone is unreadable;
 *   - in an httpOnly cookie in that student's own browser, so page scripts
 *     can't read it and it only ever goes back to this site's server;
 *   - never in a database, a log or an error message.
 *
 * Each remembered sign-in also has a row in Supabase (`remembered_sign_ins`,
 * migration 019) holding only a random id and the hash of a one-time token
 * inside the cookie. Every automatic re-sign-in swaps that token, so a copied
 * cookie stops working, and showing an old token revokes the sign-in. A
 * sign-in is kept for 30 days from the tick at most, never extended. Changing
 * REMEMBER_SECRET retires every saved sign-in. Log out, or CampX refusing the
 * saved password, ends it.
 *
 * Without REMEMBER_SECRET or the Supabase settings the option isn't offered.
 */
const COOKIE_NAME = 'dontbunk_remember';

export type RememberedSignIn = { rollNumber: string; password: string };

/** What the cookie holds, encrypted. `f`: the row's id · `t`: the current one-time token · `x`: when it ends (ms) · `kv`: which key. */
export type RememberedCookie = { v: 2; kv: string; f: string; t: string; x: number; r: string; p: string };

type Keys = { key: Buffer; version: string };

function rememberKeys(): Keys | null {
  const secret = process.env.REMEMBER_SECRET?.trim() || (process.env.NODE_ENV === 'production' ? null : 'dontbunk-local-development-remember-secret');
  if (!secret) return null;
  return {
    key: createHash('sha256').update(`dontbunk-remember\n${secret}`).digest(),
    // Names the key without revealing it, so a cookie made with an older key is told apart from a tampered one.
    version: createHash('sha256').update(`dontbunk-remember-version\n${secret}`).digest('hex').slice(0, 12),
  };
}

function supabase(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && key ? { url, key } : null;
}

/** Whether "Keep me signed in" can be offered on this deployment. */
export function canRemember(): boolean {
  return rememberKeys() !== null && supabase() !== null;
}

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const newToken = () => randomBytes(32).toString('base64url');

export function encryptRemembered(value: RememberedCookie, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

/** `null` for anything that isn't a value we wrote with this key: an older key, tampered, truncated. */
export function decryptRemembered(raw: string, key: Buffer): RememberedCookie | null {
  try {
    const bytes = Buffer.from(raw, 'base64url');
    if (bytes.length < 28) return null;
    const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const parsed = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8')) as Partial<RememberedCookie>;
    if (parsed.v !== 2) return null;
    for (const field of ['kv', 'f', 't', 'r', 'p'] as const) if (typeof parsed[field] !== 'string' || !parsed[field]) return null;
    if (typeof parsed.x !== 'number') return null;
    return parsed as RememberedCookie;
  } catch {
    return null;
  }
}

/** Calls one of migration 019's functions. Throws on any failure: callers decide whether that keeps or drops the sign-in. */
async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const db = supabase();
  if (!db) throw new Error('Supabase is not configured');
  const res = await fetch(`${db.url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: db.key, Authorization: `Bearer ${db.key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) throw new Error(`${name} failed with status ${res.status}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

async function readCookie(keys: Keys): Promise<RememberedCookie | null> {
  const raw = (await cookies()).get(COOKIE_NAME)?.value;
  return raw ? decryptRemembered(raw, keys.key) : null;
}

async function writeCookie(value: RememberedCookie, keys: Keys): Promise<void> {
  const maxAge = Math.floor((value.x - Date.now()) / 1000);
  if (maxAge <= 0) return clearCookie();
  (await cookies()).set(COOKIE_NAME, encryptRemembered(value, keys.key), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/portal-sync',
    maxAge,
  });
}

async function clearCookie(): Promise<void> {
  const store = await cookies();
  if (store.get(COOKIE_NAME)) store.delete({ name: COOKIE_NAME, path: '/portal-sync' });
}

/**
 * For the page render, which can't change cookies: whether there is a saved
 * sign-in worth trying. Doesn't touch the database; `takeRememberedSignIn` checks it.
 */
export async function hasRememberedSignIn(): Promise<boolean> {
  const keys = rememberKeys();
  if (!keys || !supabase()) return false;
  const saved = await readCookie(keys);
  return saved !== null && saved.x > Date.now();
}

/** The student ticked the box: start a 30-day saved sign-in. False (and nothing saved) if it can't be recorded. */
export async function startRemembering(signIn: RememberedSignIn): Promise<boolean> {
  const keys = rememberKeys();
  if (!keys || !supabase()) return false;
  await endRemembering('turned_off'); // a fresh tick replaces any earlier saved sign-in
  const id = randomUUID();
  const token = newToken();
  try {
    const expires = await rpc<string>('remember_start', { p_id: id, p_token_hash: hashToken(token), p_key_version: keys.version });
    const x = Date.parse(expires);
    if (Number.isNaN(x)) throw new Error('remember_start returned no expiry');
    await writeCookie({ v: 2, kv: keys.version, f: id, t: token, x, r: signIn.rollNumber, p: signIn.password }, keys);
    return true;
  } catch (error) {
    console.error(`[remember] could not start: ${error instanceof Error ? error.message : 'error'}`);
    return false;
  }
}

export type EndReason = 'logout' | 'password_refused' | 'mfa_required' | 'turned_off';

/** Log out, a refused password, or the box left unticked: revoke the row (best effort) and delete the cookie. */
export async function endRemembering(reason: EndReason): Promise<void> {
  const keys = rememberKeys();
  const saved = keys ? await readCookie(keys) : null;
  await clearCookie();
  if (!saved) return;
  try {
    await rpc('remember_end', { p_id: saved.f, p_token_hash: hashToken(saved.t), p_reason: reason });
  } catch (error) {
    console.error(`[remember] could not revoke (${reason}): ${error instanceof Error ? error.message : 'error'}`);
  }
}

export type TakeResult =
  /** Use `signIn`; the cookie already carries the new token. `stale`: another tab swapped it moments ago, so the cookie is left as it is. */
  | { status: 'ready' | 'stale'; signIn: RememberedSignIn }
  /** Nothing usable: the cookie is deleted. `reused` means an old token came back, so the sign-in was revoked. */
  | { status: 'gone'; why: 'none' | 'expired' | 'revoked' | 'unknown' | 'reused' | 'key_changed' }
  /** The database couldn't be asked: the cookie is kept, try again later. */
  | { status: 'unavailable' };

/**
 * Before an automatic re-sign-in: swap the cookie's one-time token for a new
 * one (remember_rotate) and hand back the saved details. Only a token the
 * database still knows as current gets through.
 */
export async function takeRememberedSignIn(): Promise<TakeResult> {
  const keys = rememberKeys();
  if (!keys || !supabase()) return { status: 'gone', why: 'none' };
  const raw = (await cookies()).get(COOKIE_NAME)?.value;
  if (!raw) return { status: 'gone', why: 'none' };
  const saved = decryptRemembered(raw, keys.key);
  if (!saved) {
    // Unreadable: an older key (REMEMBER_SECRET changed) or a damaged cookie.
    await clearCookie();
    return { status: 'gone', why: 'key_changed' };
  }
  if (saved.x <= Date.now()) {
    await clearCookie();
    return { status: 'gone', why: 'expired' };
  }
  const token = newToken();
  let outcome: string;
  try {
    outcome = await rpc<string>('remember_rotate', { p_id: saved.f, p_token_hash: hashToken(saved.t), p_new_token_hash: hashToken(token), p_key_version: keys.version });
  } catch (error) {
    console.error(`[remember] could not check the saved sign-in: ${error instanceof Error ? error.message : 'error'}`);
    return { status: 'unavailable' };
  }
  const signIn = { rollNumber: saved.r, password: saved.p };
  if (outcome === 'rotated') {
    await writeCookie({ ...saved, t: token }, keys);
    return { status: 'ready', signIn };
  }
  if (outcome === 'stale') return { status: 'stale', signIn };
  await clearCookie();
  const why = outcome === 'expired' || outcome === 'revoked' || outcome === 'reused' || outcome === 'key_changed' ? outcome : 'unknown';
  if (why === 'reused') console.error('[remember] an old saved sign-in came back, so it was revoked.');
  return { status: 'gone', why };
}
