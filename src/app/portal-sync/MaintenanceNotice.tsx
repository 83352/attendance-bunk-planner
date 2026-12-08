'use client';

import { useEffect, useRef } from 'react';
import { CAMPX_PORTAL_URL } from '@/lib/campx-url';

const COPY = {
  'portal-changed': {
    title: 'dontbunk is being fixed',
    body: 'CampX changed something, so dontbunk can’t show a number you can trust. It’s off until it’s fixed.',
  },
  planned: {
    title: 'dontbunk will be back soon',
    body: 'dontbunk is being updated and is switched off for now.',
  },
};

/**
 * Blocks the whole site: when the portal stops answering the way dontbunk
 * expects, or while the site is switched off for maintenance (see lib/maintenance.ts). A native modal dialog: the page behind it is inert, and it can't be
 * dismissed (no close button, and Escape or any other close reopens it).
 */
export function MaintenanceNotice({ reason = 'portal-changed' }: { reason?: keyof typeof COPY }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    // Browsers that support it ignore Escape and other close requests outright.
    element.setAttribute('closedby', 'none');
    if (!element.open) element.showModal();
    // Start on the title, not on "Open CampX": the notice is there to be read first,
    // and a focus ring on a button nobody touched would be the first thing seen.
    title.current?.focus();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="maintenance-title"
      aria-describedby="maintenance-body"
      onCancel={(event) => event.preventDefault()}
      // Escape can't always be stopped (browsers allow it before the visitor has interacted), so a close just reopens it.
      onClose={(event) => {
        event.currentTarget.showModal();
        title.current?.focus();
      }}
      // Always centred, never a sheet: nothing here can be swiped or closed away.
      className="frame m-auto max-h-[min(86dvh,760px)] w-[calc(100%-32px)] max-w-[560px] overflow-y-auto overscroll-contain p-0 text-ink"
    >
      <div role="alert">
        <div className="sticky top-0 z-10 border-b border-rule bg-panel px-5 py-3">
          <h1 ref={title} id="maintenance-title" tabIndex={-1} className="section-title text-[20px] leading-[1.2]">{COPY[reason].title}</h1>
        </div>
        <div className="grid gap-3 px-5 pt-4 pb-6 text-body leading-[1.55]">
          <p id="maintenance-body">{COPY[reason].body}</p>
          <p className="text-muted">Your attendance is still on CampX. Check back later.</p>
          <div className="mt-2 grid gap-3 phone:grid-cols-2">
            <a href={CAMPX_PORTAL_URL} target="_blank" rel="noopener noreferrer" className="btn-primary">Open CampX<span className="sr-only"> (opens in a new tab)</span></a>
            <button type="button" onClick={() => window.location.reload()} className="btn-secondary">Try again</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
