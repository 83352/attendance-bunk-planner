/**
 * Which "add dontbunk to your home screen" hint a visitor gets, if any.
 *
 * Only phones get one. Android phones get an Install button, but only once
 * the browser fires `beforeinstallprompt` (Chrome doesn't fire it when the app
 * is already installed, or in browsers that can't install). iPhones get the
 * Share → Add to Home Screen steps, but only in Safari itself: in-app browsers
 * (Instagram, Gmail, …) and other iOS browsers have no such entry or put it
 * somewhere else, and their user agents leave out Safari's `Version/…Safari/`.
 */
export type InstallPlatform = 'android' | 'ios';

export function installPlatform(userAgent: string): InstallPlatform | null {
  if (/Android/i.test(userAgent)) {
    // Android tablets leave "Mobile" out of the user agent.
    return /Mobile/i.test(userAgent) ? 'android' : null;
  }
  if (/iPhone|iPod/.test(userAgent)) {
    const safari = /Version\/[\d.]+.*Safari\//.test(userAgent);
    const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|GSA\/|FBAN|FBAV|Instagram|Line\/|Snapchat|Twitter|LinkedInApp/.test(userAgent);
    return safari && !otherBrowser ? 'ios' : null;
  }
  return null;
}

/** localStorage key: "dismissed" once a student says Not now / Got it, "installed" once it ran as an app. */
export const INSTALL_PROMPT_KEY = 'dontbunk_install_prompt';

export type InstallPromptMemory = 'dismissed' | 'installed' | null;

export function readInstallPromptMemory(storage: Pick<Storage, 'getItem'> | undefined): InstallPromptMemory {
  try {
    const value = storage?.getItem(INSTALL_PROMPT_KEY);
    return value === 'dismissed' || value === 'installed' ? value : null;
  } catch {
    return null; // storage unavailable (private mode): it just won't be remembered
  }
}

export function rememberInstallPrompt(storage: Pick<Storage, 'setItem'> | undefined, value: Exclude<InstallPromptMemory, null>): void {
  try {
    storage?.setItem(INSTALL_PROMPT_KEY, value);
  } catch {
    /* storage unavailable: it just won't be remembered */
  }
}
