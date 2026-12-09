import {
  installPlatform, mayShowAutomatically, readInstallRecord, rememberInstalled, rememberShowing, type InstallPlatform,
} from './install-prompt';

/**
 * One shared state for the install overlay, so the footer link, the timer the signed-in result starts and
 * the overlay itself (all mounted in different places) agree. Client only: `startInstallWatch` runs once from
 * the controller in PageShell, which also catches Chrome's install event as early as the page allows.
 */

/** Chrome's install event; not in TypeScript's DOM types. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface InstallSnapshot {
  /** Set once the page is up, and only on a phone that can install and isn't running as the app. */
  platform: InstallPlatform | null;
  /** Android: Chrome gave us an install event, so the Install button works. */
  canPrompt: boolean;
  open: boolean;
}

export const SERVER_INSTALL_SNAPSHOT: InstallSnapshot = { platform: null, canPrompt: false, open: false };

let snapshot = SERVER_INSTALL_SNAPSHOT;
let installEvent: BeforeInstallPromptEvent | null = null;
let automaticWanted = false;
let automaticDone = false;
const listeners = new Set<() => void>();

function set(next: Partial<InstallSnapshot>) {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((listener) => listener());
}

export function subscribeInstall(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const getInstallSnapshot = () => snapshot;

function storage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function runningAsApp(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** Opens the overlay by itself if the stored record allows it; an Android phone waits for Chrome's event first. */
function tryAutomatic() {
  if (!automaticWanted || !snapshot.platform || snapshot.open) return;
  if (snapshot.platform === 'android' && !installEvent) return;
  automaticWanted = false;
  if (!mayShowAutomatically(readInstallRecord(storage()), Date.now())) return;
  rememberShowing(storage(), Date.now());
  set({ open: true });
}

/** Asked once the student has their number, a moment after it shows. At most once per page load. */
export function requestAutomaticInstall() {
  if (automaticDone) return;
  automaticDone = true;
  automaticWanted = true;
  tryAutomatic();
}

/** From the footer link: any time, and not counted toward the two automatic showings. */
export function openInstall() {
  if (snapshot.platform) set({ open: true });
}

export function closeInstall() {
  if (snapshot.open) set({ open: false });
}

/** Android's Install button. Chrome allows one prompt() per event. */
export async function runInstall() {
  const event = installEvent;
  if (!event) return;
  installEvent = null;
  set({ canPrompt: false });
  try {
    await event.prompt();
    const { outcome } = await event.userChoice;
    if (outcome === 'accepted') rememberInstalled(storage());
  } catch {
    /* the prompt was refused or interrupted: the overlay just closes */
  }
  closeInstall();
}

export function startInstallWatch(): () => void {
  if (runningAsApp()) {
    // Android's installed app shares storage with Chrome, so the browser tab won't ask again.
    rememberInstalled(storage());
    set({ platform: null, canPrompt: false, open: false });
    return () => {};
  }
  // Development only: /dev/states?install=android|ios stands in for a phone's user agent, so the footer link can be seen.
  const forced = process.env.NODE_ENV === 'development' ? new URLSearchParams(location.search).get('install') : null;
  const detected = forced === 'android' || forced === 'ios' ? forced : installPlatform(navigator.userAgent);
  const found = readInstallRecord(storage())?.installed ? null : detected;
  set({ platform: found });
  if (!found) return () => {};

  const onBeforeInstall = (event: Event) => {
    // Keep Chrome's own install bar away; the overlay offers the same thing.
    event.preventDefault();
    installEvent = event as BeforeInstallPromptEvent;
    set({ canPrompt: true });
    tryAutomatic();
  };
  const onInstalled = () => {
    rememberInstalled(storage());
    installEvent = null;
    set({ platform: null, canPrompt: false, open: false });
  };
  if (found === 'android') window.addEventListener('beforeinstallprompt', onBeforeInstall);
  window.addEventListener('appinstalled', onInstalled);
  tryAutomatic();
  return () => {
    window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    window.removeEventListener('appinstalled', onInstalled);
  };
}
