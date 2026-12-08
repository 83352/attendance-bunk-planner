/**
 * Light or dark: the system's scheme, unless the student picked one with the header's button. The pick is
 * kept in this browser and set on <html> as `data-scheme` before the first paint (schemeScript, in layout.tsx),
 * so the other scheme never flashes; tokens.css's `dark` variant reads it.
 */
type Scheme = 'light' | 'dark';

const SCHEME_KEY = 'dontbunk.scheme';

/** Runs in <head>, before anything is drawn. */
export const schemeScript = `(function(){try{var s=localStorage.getItem(${JSON.stringify(SCHEME_KEY)});`
  + `if(s==='light'||s==='dark')document.documentElement.setAttribute('data-scheme',s)}catch(e){}})()`;

const systemScheme = (): Scheme => (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

/** A switch whose crossfade hasn't drawn it yet: where it's going, and what to set. A quick second tap goes back. */
let switching: { to: Scheme; picked: Scheme | null } | null = null;

/** The scheme on screen now. (The /dev/states preview's scheme=light sets the attribute too.) */
function shownScheme(): Scheme {
  if (switching) return switching.to;
  const picked = document.documentElement.getAttribute('data-scheme');
  return picked === 'light' || picked === 'dark' ? picked : systemScheme();
}

function finishSwitch(): void {
  if (!switching) return;
  apply(switching.picked);
  switching = null;
}

function apply(picked: Scheme | null): void {
  if (picked) document.documentElement.setAttribute('data-scheme', picked);
  else document.documentElement.removeAttribute('data-scheme');
}

/**
 * Switches to the other scheme, crossfading where the browser can. Switching to the system's own scheme
 * forgets the pick, so the page follows the system again from then on.
 */
export function switchScheme(): void {
  const next: Scheme = shownScheme() === 'dark' ? 'light' : 'dark';
  const picked = next === systemScheme() ? null : next;
  try {
    if (picked) window.localStorage.setItem(SCHEME_KEY, picked);
    else window.localStorage.removeItem(SCHEME_KEY);
  } catch {
    /* storage unavailable: the switch still holds for this page */
  }
  switching = { to: next, picked };
  const fade = typeof document.startViewTransition === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!fade) return finishSwitch();
  document.startViewTransition(finishSwitch);
  // The crossfade starts from a drawn frame, which a tab that isn't drawing never makes: switch anyway.
  window.setTimeout(finishSwitch, 300);
}

/** Keeps other open tabs in step with a switch made in one of them. */
export function followSchemeElsewhere(): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== SCHEME_KEY) return;
    apply(event.newValue === 'light' || event.newValue === 'dark' ? event.newValue : null);
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}
