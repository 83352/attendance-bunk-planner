/**
 * Which "add dontbunk to your home screen" hint a visitor gets, if any.
 *
 * Only phones get one. Android phones in a real browser get an Install button
 * once it fires `beforeinstallprompt`, or Chrome's menu steps if it never does;
 * in-app browsers and WebViews (Instagram, Facebook, …) get nothing, as they
 * have no such menu. iPhones get the
 * Share → Add to Home Screen steps, but only in Safari itself: in-app browsers
 * (Instagram, Gmail, …) and other iOS browsers have no such entry or put it
 * somewhere else, and their user agents leave out Safari's `Version/…Safari/`.
 */
export type InstallPlatform = 'android' | 'ios';

export function installPlatform(userAgent: string): InstallPlatform | null {
  if (/Android/i.test(userAgent)) {
    // Android tablets leave "Mobile" out of the user agent; WebViews say "wv" or name the app.
    const inApp = /; wv\)|FBAN|FBAV|FB_IAB|Instagram|Snapchat|LinkedInApp|Line\/|Twitter/.test(userAgent);
    return /Mobile/i.test(userAgent) && !inApp ? 'android' : null;
  }
  if (/iPhone|iPod/.test(userAgent)) {
    const safari = /Version\/[\d.]+.*Safari\//.test(userAgent);
    const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|GSA\/|FBAN|FBAV|Instagram|Line\/|Snapchat|Twitter|LinkedInApp/.test(userAgent);
    return safari && !otherBrowser ? 'ios' : null;
  }
  return null;
}

/** localStorage key for what the install overlay has done so far (see InstallRecord). */
export const INSTALL_PROMPT_KEY = 'dontbunk_install_prompt';

/** The overlay shows by itself twice at most, the second time a visit at least this long after the first. */
export const MAX_AUTOMATIC_SHOWINGS = 2;
export const SECOND_SHOWING_AFTER_MS = 12 * 60 * 60 * 1000;

/** What is remembered: it ran as an app (or was installed), or how many times it showed by itself and when last. */
export type InstallRecord = { installed: true } | { installed?: false; shown: number; lastShownAt: number };

/**
 * Stored as `{"v":1,...}`. The first version stored the bare strings "dismissed" (one showing already made, so
 * those students still get the second one) and "installed". Anything else, or storage that throws, reads as
 * nothing remembered: the page must never break over this.
 */
export function readInstallRecord(storage: Pick<Storage, 'getItem'> | undefined): InstallRecord | null {
  try {
    const value = storage?.getItem(INSTALL_PROMPT_KEY);
    if (value === 'installed') return { installed: true };
    if (value === 'dismissed') return { shown: 1, lastShownAt: 0 };
    if (!value) return null;
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed !== 'object' || parsed === null || (parsed as { v?: unknown }).v !== 1) return null;
    const { installed, shown, lastShownAt } = parsed as { installed?: unknown; shown?: unknown; lastShownAt?: unknown };
    if (installed === true) return { installed: true };
    if (typeof shown === 'number' && Number.isInteger(shown) && shown >= 0 && typeof lastShownAt === 'number' && Number.isFinite(lastShownAt)) {
      return { shown, lastShownAt };
    }
    return null;
  } catch {
    return null; // storage unavailable (private mode) or not JSON: it just won't be remembered
  }
}

/** Whether the overlay may open on its own now. Opening it from the footer link never asks this. */
export function mayShowAutomatically(record: InstallRecord | null, now: number): boolean {
  if (!record) return true;
  if (record.installed) return false;
  if (record.shown >= MAX_AUTOMATIC_SHOWINGS) return false;
  if (record.shown === 0) return true;
  // A clock set back counts as long enough rather than locking the second showing away.
  return now < record.lastShownAt || now - record.lastShownAt >= SECOND_SHOWING_AFTER_MS;
}

function write(storage: Pick<Storage, 'setItem'> | undefined, record: object): void {
  try {
    storage?.setItem(INSTALL_PROMPT_KEY, JSON.stringify({ v: 1, ...record }));
  } catch {
    /* storage unavailable: it just won't be remembered */
  }
}

/** Counts one automatic showing, made at `now`. */
export function rememberShowing(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined, now: number): void {
  const record = readInstallRecord(storage);
  if (record?.installed) return;
  write(storage, { shown: (record?.shown ?? 0) + 1, lastShownAt: now });
}

export function rememberInstalled(storage: Pick<Storage, 'setItem'> | undefined): void {
  write(storage, { installed: true });
}
