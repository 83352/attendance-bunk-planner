import { describe, expect, it } from 'vitest';
import { installPlatform, readInstallPromptMemory, rememberInstallPrompt, INSTALL_PROMPT_KEY } from './install-prompt';

const UA = {
  androidChrome: 'Mozilla/5.0 (Linux; Android 14; 23021RAA2Y) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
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

  it('skips tablets and desktops', () => {
    expect(installPlatform(UA.androidTablet)).toBeNull();
    expect(installPlatform(UA.ipad)).toBeNull();
    expect(installPlatform(UA.windowsChrome)).toBeNull();
  });
});

describe('install prompt memory', () => {
  function memoryStorage() {
    const items = new Map<string, string>();
    return { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v), items };
  }

  it('remembers a dismissal and an install', () => {
    const storage = memoryStorage();
    expect(readInstallPromptMemory(storage)).toBeNull();
    rememberInstallPrompt(storage, 'dismissed');
    expect(readInstallPromptMemory(storage)).toBe('dismissed');
    rememberInstallPrompt(storage, 'installed');
    expect(storage.items.get(INSTALL_PROMPT_KEY)).toBe('installed');
  });

  it('ignores unknown values and storage that throws', () => {
    expect(readInstallPromptMemory({ getItem: () => 'something else' })).toBeNull();
    expect(readInstallPromptMemory({ getItem: () => { throw new Error('denied'); } })).toBeNull();
    expect(() => rememberInstallPrompt({ setItem: () => { throw new Error('quota'); } }, 'dismissed')).not.toThrow();
    expect(readInstallPromptMemory(undefined)).toBeNull();
  });
});
