'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { InstallPlatform } from '@/lib/install-prompt';
import {
  closeInstall, getInstallSnapshot, openInstall, requestAutomaticInstall, runInstall, SERVER_INSTALL_SNAPSHOT,
  startInstallWatch, subscribeInstall,
} from '@/lib/install-store';

/** Rendered under the result, so wait a moment: the student reads their number before the overlay covers it. */
const SHOW_AFTER_MS = 4000;

/** Mounted once in PageShell: catches Chrome's install event early and holds the overlay. */
export function InstallController() {
  const { platform, canPrompt, open } = useSyncExternalStore(subscribeInstall, getInstallSnapshot, () => SERVER_INSTALL_SNAPSHOT);
  useEffect(() => startInstallWatch(), []);
  if (!platform) return null;
  return <InstallOverlay platform={platform} canPrompt={canPrompt} open={open} onInstall={runInstall} onClose={closeInstall} />;
}

/** Rendered by the signed-in result: starts the timer for the overlay's own showing. Draws nothing. */
export function InstallPromptTrigger() {
  useEffect(() => {
    const timer = setTimeout(requestAutomaticInstall, SHOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return null;
}

/** The footer's "Add to home screen": only after mount, and only on a phone that can install. */
export function InstallLink() {
  const { platform } = useSyncExternalStore(subscribeInstall, getInstallSnapshot, () => SERVER_INSTALL_SNAPSHOT);
  if (!platform) return null;
  // Its own line under the credit: in the credit's row it could wrap and leave a line ending in a dot.
  return <button type="button" onClick={openInstall} className="btn-quiet-muted text-[13px]">Add to home screen</button>;
}

/** Dev states page only: the overlay for this platform, open at once. */
export function InstallPrompt({ preview }: { preview: InstallPlatform | 'android-steps' }) {
  const [open, setOpen] = useState(true);
  return <InstallOverlay platform={preview === 'ios' ? 'ios' : 'android'} canPrompt={preview === 'android'} open={open} onInstall={async () => setOpen(false)} onClose={() => setOpen(false)} />;
}

/**
 * Offers to add dontbunk to the home screen on the whole screen, nothing of the page behind it. A modal
 * dialog (the page goes inert and holds still), kept mounted so it can rise and sink; `onClose` fires
 * however it closed.
 */
function InstallOverlay({ platform, canPrompt, open, onInstall, onClose }: {
  platform: InstallPlatform;
  /** Android: the Install button works. Without it (Chrome never fired its event) the steps are shown instead. */
  canPrompt: boolean;
  open: boolean;
  onInstall: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // The guards make this safe to run twice (StrictMode) and after the dialog already closed itself.
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog ref={dialog} aria-labelledby="install-prompt-title" onClose={onClose} className="fullscreen">
      <div className="mx-auto flex min-h-full w-full max-w-[360px] flex-col items-center justify-center px-6 py-8 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- the app icon at 96px; next/image adds nothing here */}
        <img src="/icon-512.png" alt="" width={96} height={96} className="size-24 border border-edge" />
        <h2 id="install-prompt-title" className="mt-6 text-[24px] leading-[1.2] font-extrabold tracking-[-.015em]">Add dontbunk to your home screen</h2>
        <p className="mt-2 text-[15px] leading-[1.45] text-muted">It opens like an app, straight to your number.</p>

        {platform === 'ios' ? (
          <ol className="mt-7 w-full space-y-3 text-left text-[15px] leading-[1.45]">
            <Step n={1}>
              Tap <ShareIcon /> <strong>Share</strong> in Safari (under <strong><MoreIcon /><span className="sr-only">⋯</span></strong> on newer iPhones).
            </Step>
            <Step n={2}>Choose <strong>Add to Home Screen</strong>.</Step>
          </ol>
        ) : canPrompt ? (
          <button type="button" onClick={onInstall} className="btn-primary mt-7 min-h-12 w-full text-[16px]">Install</button>
        ) : (
          <ol className="mt-7 w-full space-y-3 text-left text-[15px] leading-[1.45]">
            <Step n={1}>Open Chrome&apos;s <strong>⋮</strong> menu.</Step>
            <Step n={2}>Choose <strong>Add to Home screen</strong> or <strong>Install app</strong>.</Step>
          </ol>
        )}

        <button type="button" onClick={() => dialog.current?.close()} className="btn-secondary mt-4 min-h-11 w-full">Not now</button>
      </div>
    </dialog>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center border border-edge text-[13px] leading-none font-bold">{n}</span>
      <span className="min-w-0">{children}</span>
    </li>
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
