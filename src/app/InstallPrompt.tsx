'use client';

import { useEffect, useRef, useState } from 'react';
import { installPlatform, readInstallPromptMemory, rememberInstallPrompt, type InstallPlatform } from '@/lib/install-prompt';

/** Chrome's install event; not in TypeScript's DOM types. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Rendered under the result, so wait a moment: the student reads their number before the card shows up. */
const SHOW_AFTER_MS = 4000;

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
export function InstallPrompt({ preview }: { /** Dev states page only: show the card for this platform straight away. */ preview?: InstallPlatform } = {}) {
  const [platform, setPlatform] = useState<InstallPlatform | null>(preview ?? null);
  const installEvent = useRef<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (preview) return;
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
  }, [preview]);

  if (!platform) return null;

  const close = () => {
    if (!preview) rememberInstallPrompt(storage(), 'dismissed');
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
      className="pop animate-sheet fixed inset-x-3 z-40 mx-auto max-w-[440px] p-4"
      style={{ bottom: 'calc(12px + env(safe-area-inset-bottom))' }}
    >
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- a 40px copy of the app icon; next/image adds nothing here */}
        <img src="/icon-512.png" alt="" width={40} height={40} className="size-10 shrink-0 border border-edge" />
        <div className="min-w-0">
          <h2 id="install-prompt-title" className="text-[16px] leading-[1.25] font-extrabold tracking-[-.01em]">Add dontbunk to your home screen</h2>
          {platform === 'android' ? (
            <p className="mt-1 text-small leading-[1.45] text-muted">Opens like an app, straight to your number.</p>
          ) : (
            <p className="mt-1 text-small leading-[1.45] text-muted">
              Tap <ShareIcon /> <strong className="text-ink">Share</strong> in Safari (under <strong className="text-ink"><MoreIcon /><span className="sr-only">⋯</span></strong> on newer iPhones), then <strong className="text-ink">Add to Home Screen</strong>.
            </p>
          )}
        </div>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        {platform === 'android' ? (
          <>
            <button type="button" onClick={close} className="btn-secondary">Not now</button>
            <button type="button" onClick={install} className="btn-primary min-h-11 w-auto px-5 text-[15px]">Install</button>
          </>
        ) : (
          <button type="button" onClick={close} className="btn-secondary">Close</button>
        )}
      </div>
    </aside>
  );
}

/** Safari's Share symbol, a box with an arrow coming out of the top, in the site's 2px square-cap line (drawn 1:1). */
function ShareIcon() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 12 15" width="12" height="15" className="inline-block align-[-2px] text-ink" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter">
      <path d="M6 10V3M3.5 4.5 6 2l2.5 2.5" />
      <path d="M3 8H1v6h10V8H9" />
    </svg>
  );
}

/** Safari's More button on newer iPhones: three dots, square like the dots in the help and info icons. */
function MoreIcon() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 14 6" width="14" height="6" className="inline-block align-baseline" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square">
      <path d="M2 3h.01M7 3h.01M12 3h.01" />
    </svg>
  );
}
