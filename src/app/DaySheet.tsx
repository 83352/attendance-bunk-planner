'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';

/**
 * A tapped day's classes in a modal pop-up: a sheet rising from the bottom on phones, a full-height panel down
 * the right edge from 650px (the `sheet` and `drawer` rules in tokens.css). It stays mounted so the closing slide
 * can play; `open` shows or hides it, and `onClose` tells the owner of the open day when it was closed from inside
 * (Close, a tap on the scrim, or the browser's own cancel).
 */
export function DaySheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // The guards make this safe to run twice (StrictMode) and to run after the dialog already closed itself.
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    // One dialog serves every day and keeps its scroll across close, so a new day starts at the top.
    if (open && !element.open) { element.showModal(); element.scrollTop = 0; }
    if (!open && element.open) element.close();
  }, [open]);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        // The scrim is the dialog's own backdrop; from 650px the empty part of the panel is the dialog too, so check the box.
        const element = dialog.current;
        if (!element || event.target !== element) return;
        const box = element.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) element.close();
      }}
      className="sheet drawer frame overflow-y-auto overscroll-contain p-0 text-ink"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-rule bg-panel px-4 py-3">
        <h2 id={titleId} className="min-w-0 text-[15px] leading-[1.3] font-bold">{title}</h2>
        <button type="button" onClick={() => dialog.current?.close()} className="btn-secondary shrink-0">Close</button>
      </div>
      <div className="px-4 pb-5">{children}</div>
    </dialog>
  );
}
