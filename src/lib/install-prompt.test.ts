import { describe, expect, it } from 'vitest';
import { installPlatform, mayShowAutomatically, readInstallRecord, rememberInstalled, rememberShowing, INSTALL_PROMPT_KEY } from './install-prompt';

const UA = {
  androidChrome: 'Mozilla/5.0 (Linux; Android 14; 23021RAA2Y) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  androidInstagram: 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/125.0.0.0 Mobile Safari/537.36 Instagram 334.0.0.42.95 Android',
  androidTablet: 'Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  iphoneSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  iphoneInstagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.0.0',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  windowsChrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

describe('installPlatform', () => {
  it('offers the Install button on Android phones', () => {
    expect(installPlatform(UA.androidChrome)).toBe('android');
  });

  it('offers the Share steps only in Safari on an iPhone', () => {
    expect(installPlatform(UA.iphoneSafari)).toBe('ios');
    expect(installPlatform(UA.iphoneChrome)).toBeNull();
    expect(installPlatform(UA.iphoneInstagram)).toBeNull();
  });

  it('skips Android in-app browsers', () => {
    expect(installPlatform(UA.androidInstagram)).toBeNull();
  });

  it('skips tablets and desktops', () => {
    expect(installPlatform(UA.androidTablet)).toBeNull();
    expect(installPlatform(UA.ipad)).toBeNull();
    expect(installPlatform(UA.windowsChrome)).toBeNull();
  });
});

describe('install prompt record', () => {
  const HOUR = 60 * 60 * 1000;
  function memoryStorage(initial?: string) {
    const items = new Map<string, string>(initial === undefined ? [] : [[INSTALL_PROMPT_KEY, initial]]);
    return { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v), items };
  }

  it('shows on the first visit', () => {
    const storage = memoryStorage();
    expect(mayShowAutomatically(readInstallRecord(storage), 1000)).toBe(true);
    rememberShowing(storage, 1000);
    expect(JSON.parse(storage.items.get(INSTALL_PROMPT_KEY)!)).toEqual({ v: 1, shown: 1, lastShownAt: 1000 });
  });

  it('shows a second time only 12 hours or more after the first', () => {
    const storage = memoryStorage();
    rememberShowing(storage, 1000);
    expect(mayShowAutomatically(readInstallRecord(storage), 1000 + 12 * HOUR - 1)).toBe(false);
    expect(mayShowAutomatically(readInstallRecord(storage), 1000 + 12 * HOUR)).toBe(true);
    expect(mayShowAutomatically(readInstallRecord(storage), 500)).toBe(true); // clock set back
  });

  it('never shows a third time', () => {
    const storage = memoryStorage();
    rememberShowing(storage, 0);
    rememberShowing(storage, 13 * HOUR);
    expect(readInstallRecord(storage)).toEqual({ shown: 2, lastShownAt: 13 * HOUR });
    expect(mayShowAutomatically(readInstallRecord(storage), 1000 * HOUR)).toBe(false);
  });

  it('reads the old "dismissed" as one showing already made', () => {
    const record = readInstallRecord(memoryStorage('dismissed'));
    expect(record).toEqual({ shown: 1, lastShownAt: 0 });
    expect(mayShowAutomatically(record, 13 * HOUR)).toBe(true);
    const storage = memoryStorage('dismissed');
    rememberShowing(storage, 13 * HOUR);
    expect(mayShowAutomatically(readInstallRecord(storage), 1000 * HOUR)).toBe(false);
  });

  it('reads the old "installed" and a stored install as installed, for good', () => {
    expect(readInstallRecord(memoryStorage('installed'))).toEqual({ installed: true });
    const storage = memoryStorage();
    rememberShowing(storage, 0);
    rememberInstalled(storage);
    expect(readInstallRecord(storage)).toEqual({ installed: true });
    expect(mayShowAutomatically(readInstallRecord(storage), 1000 * HOUR)).toBe(false);
    rememberShowing(storage, 1); // a showing never undoes an install
    expect(readInstallRecord(storage)).toEqual({ installed: true });
  });

  it('treats corrupt values as nothing remembered', () => {
    for (const bad of ['{not json', 'null', '7', '{"v":2,"shown":1,"lastShownAt":0}', '{"v":1,"shown":"x"}', '{"v":1,"shown":-1,"lastShownAt":0}', 'something else']) {
      expect(readInstallRecord(memoryStorage(bad))).toBeNull();
    }
  });

  it('survives storage that throws or is missing', () => {
    const throwing = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('quota'); } };
    expect(readInstallRecord(throwing)).toBeNull();
    expect(() => rememberShowing(throwing, 0)).not.toThrow();
    expect(() => rememberInstalled(throwing)).not.toThrow();
    expect(readInstallRecord(undefined)).toBeNull();
    expect(() => rememberShowing(undefined, 0)).not.toThrow();
  });
});
