'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { InfoIcon } from './icons';

/** Nudges an opened popover left (or right) so it never runs past the screen edge. */
function keepOnScreen(element: HTMLElement | null) {
  if (!element) return;
  element.style.left = '';
  const { left, right } = element.getBoundingClientRect();
  const margin = 16;
  // clientWidth, not innerWidth: on phones innerWidth grows to fit whatever overflows, this tip included.
  const overflowRight = right - (document.documentElement.clientWidth - margin);
  // Moves the box itself (not a transform), so a phone never counts the unshifted box as page width and lets the page scroll sideways.
  if (overflowRight > 0) element.style.left = `${-Math.min(overflowRight, left - margin)}px`;
}

/**
 * A small "i" that opens a short explanation right where it's needed. Opens on
 * tap or Enter, closes on Esc, tapping elsewhere, or tapping it again.
 */
export function InfoTip({ label, anchor = 'self', children }: { label: string; /** 'field': span the nearest positioned ancestor's full width, below it (for form fields). 'self': open under the button and shift to stay on screen. */ anchor?: 'self' | 'field'; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    const onPointer = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  return (
    <span ref={root} className={`inline-flex align-middle ${anchor === 'self' ? 'relative' : ''}`}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
        // Looks 18px; hit-area grows the tap target to 44px without moving anything.
        className={`hit-area inline-grid size-[18px] cursor-pointer place-items-center transition-colors duration-150 ease-out hover:text-ink ${open ? 'text-ink' : 'text-muted'}`}
      >
        <InfoIcon size={15} />
      </button>
      {open && (
        <span
          id={id}
          role="note"
          ref={anchor === 'self' ? keepOnScreen : undefined}
          // Resets what it would inherit from a label (weight, colour, alignment), so it always reads as plain text.
          className={`pop animate-tip absolute top-full z-30 mt-2 block max-w-[280px] px-3 py-2.5 text-left text-small leading-[1.45] font-normal tracking-normal whitespace-normal normal-case text-ink ${
            anchor === 'self' ? 'left-0 w-[min(280px,calc(100vw-32px))]' : 'inset-x-0'
          }`}
        >
          {children}
        </span>
      )}
    </span>
  );
}
