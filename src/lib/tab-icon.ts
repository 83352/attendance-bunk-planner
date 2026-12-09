// The browser-tab icon follows the sun (see TabIcon). Next links the night icons itself, from
// src/app/icon.svg and favicon.ico; these are the day twins that scripts/brand-assets.mjs draws into public/.
const DAY_ICON: Record<string, string> = {
  '/icon.svg': '/icon-day.svg',
  '/favicon.ico': '/favicon-day.ico',
};

/** The part of a `<link>` this needs, so tests can use a plain object. */
export type IconLink = {
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
};

const NIGHT = 'data-night-href';
const WRITTEN = 'data-written-href';

/**
 * Points each tab-icon link at the day or the night file. Returns whether it changed any link.
 * Safe to call again and again: it writes only where a link is wrong. A link's own href is read as
 * the night original unless it is the one written here, so a link Next or React re-renders with a
 * new href (a new hash after a deploy, say) is picked up too. Other links are left alone.
 */
export function applyTabIcon(links: Iterable<IconLink>, day: boolean): boolean {
  let changed = false;
  for (const link of links) {
    const href = link.getAttribute('href');
    if (!href) continue;
    const original = href === link.getAttribute(WRITTEN) ? (link.getAttribute(NIGHT) ?? href) : href;
    const path = original.split('?')[0];
    const dayPath = DAY_ICON[path];
    if (!dayPath) continue;
    // The day files have no content hash, so they are fetched as they are.
    const wanted = day ? dayPath : original;
    link.setAttribute(NIGHT, original);
    link.setAttribute(WRITTEN, wanted);
    if (href !== wanted) {
      link.setAttribute('href', wanted);
      changed = true;
    }
  }
  return changed;
}
