'use client';

import { useEffect, useRef, useState } from 'react';
import { installPlatform, readInstallPromptMemory, rememberInstallPrompt, type InstallPlatform } from '@/lib/install-prompt';

/** Chrome's install event; not in TypeScript's DOM types. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Wait a moment after the page loads, so the card doesn't land on top of the first thing a student reads. */
const SHOW_AFTER_MS = 3000;

function runningAsApp(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function storage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

/**
 * A small card at the bottom of the screen that offers to add dontbunk to the
 * home screen. Phones only, never when it's already running as an installed
 * app, and never again once the student closes it.
 */
export function InstallPrompt() {
  const [platform, setPlatform] = useState<InstallPlatform | null>(null);
  const installEvent = useRef<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (runningAsApp()) {
      // Android's installed app shares storage with Chrome, so the browser tab won't ask again.
      rememberInstallPrompt(storage(), 'installed');
      return;
    }
    if (readInstallPromptMemory(storage())) return;
    const found = installPlatform(navigator.userAgent);
    if (!found) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const showSoon = () => { timer ??= setTimeout(() => setPlatform(found), SHOW_AFTER_MS); };

    const onBeforeInstall = (event: Event) => {
      // Keep Chrome's own install bar away; the card offers the same thing.
      event.preventDefault();
      installEvent.current = event as BeforeInstallPromptEvent;
      showSoon();
    };
    const onInstalled = () => {
      rememberInstallPrompt(storage(), 'installed');
      installEvent.current = null;
      setPlatform(null);
    };

    if (found === 'ios') showSoon();
    // On Android the card waits for Chrome to say the app can be installed.
    else window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (!platform) return null;

  const close = () => {
    rememberInstallPrompt(storage(), 'dismissed');
    setPlatform(null);
  };

  const install = async () => {
    const event = installEvent.current;
    if (!event) return close();
    installEvent.current = null; // Chrome allows one prompt() per event
    await event.prompt();
    const { outcome } = await event.userChoice;
    rememberInstallPrompt(storage(), outcome === 'accepted' ? 'installed' : 'dismissed');
    setPlatform(null);
  };

  return (
    <aside
      aria-labelledby="install-prompt-title"
      className="card animate-rise fixed inset-x-3 z-40 mx-auto max-w-[440px] p-4 text-black"
      style={{ bottom: 'calc(12px + env(safe-area-inset-bottom))' }}
    >
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- a 40px copy of the app icon; next/image adds nothing here */}
        <img src="/icon-512.png" alt="" width={40} height={40} className="size-10 shrink-0 border-2 border-edge" />
        <div className="min-w-0">
          <h2 id="install-prompt-title" className="heading m-0 text-[18px] leading-tight">Add dontbunk to your home screen</h2>
          {platform === 'android' ? (
            <p className="m-0 mt-1 text-[14px] leading-[1.45] text-muted">It opens like an app, straight to your bunk count.</p>
          ) : (
            <p className="m-0 mt-1 text-[14px] leading-[1.45] text-muted">
              Tap <ShareIcon /> <strong className="text-black">Share</strong> in Safari (under <strong className="text-black">⋯</strong> on newer iPhones), then <strong className="text-black">Add to Home Screen</strong>.
            </p>
          )}
        </div>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        {platform === 'android' ? (
          <>
            <button type="button" onClick={close} className="chip">Not now</button>
            <button type="button" onClick={install} className="chip border-[length:var(--ui-border)] bg-orange text-on-accent">Install</button>
          </>
        ) : (
          <button type="button" onClick={close} className="chip">Got it</button>
        )}
      </div>
    </aside>
  );
}

/** Safari's Share symbol: a box with an arrow coming out of the top. */
function ShareIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 20" className="inline-block h-[1.1em] w-auto align-[-0.2em]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 13V1.5M4.5 5 8 1.5 11.5 5" />
      <path d="M5.5 8H2.5v10.5h11V8h-3" />
    </svg>
  );
}
