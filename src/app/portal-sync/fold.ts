/**
 * The moment the last question is answered, the questions fold into a one-line summary and the
 * result takes their place, so everything under it moves. Without help the blocks below would
 * snap to their new places while the result above is still fading in, and the page would read
 * bottom first. Instead they glide from where they were on screen (FLIP: measured before the
 * answer re-renders, played after), and a block new to the page (Heads up) comes in once the
 * room for it has opened. Transforms and opacity only, so it all stays on the compositor.
 */

const FOLD_MS = 420;
/** Most of the glide (an expo-out curve) is done by then, so the new block doesn't fade in under a moving one. */
const NEW_BLOCK_DELAY_MS = 240;

/** Where each of the grid's blocks is on screen: read just before the answer is saved. */
export function readBlockTops(grid: HTMLElement): Map<Element, number> {
  return new Map([...grid.children].map((block) => [block, block.getBoundingClientRect().top]));
}

/** Plays the fold for the blocks after `result`; call it in a layout effect, before the first frame. */
export function playFold(grid: HTMLElement, before: Map<Element, number>, result: Element | null) {
  const blocks = [...grid.children];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const easing = getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim() || 'cubic-bezier(.16, 1, .3, 1)';
  for (const block of blocks.slice(result ? blocks.indexOf(result) + 1 : 0)) {
    // The install card is fixed to the screen: it has its own entrance and isn't in the flow.
    if (getComputedStyle(block).position === 'fixed') continue;
    const was = before.get(block);
    if (was === undefined) {
      block.animate(
        reduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }],
        { duration: reduced ? 200 : FOLD_MS, delay: reduced ? 0 : NEW_BLOCK_DELAY_MS, easing, fill: 'backwards' },
      );
      continue;
    }
    // Capped at a screen's height: a block that comes from further away is off screen for the rest anyway.
    const offset = Math.max(-innerHeight, Math.min(innerHeight, was - block.getBoundingClientRect().top));
    if (reduced || Math.abs(offset) < 1) continue;
    block.animate([{ translate: `0 ${offset}px` }, { translate: '0 0' }], { duration: FOLD_MS, easing });
  }
}
