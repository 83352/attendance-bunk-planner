'use client';

import { useEffect } from 'react';
import { isDaytimeInHyderabad } from '@/domain/schedule/sun';
import { applyTabIcon } from '@/lib/tab-icon';

/**
 * Switches the browser-tab icon with the sun in Hyderabad: the day icon from sunrise to sunset, the
 * usual one after. Only the tab's icon links change; the home-screen icon and the manifest stay. It acts
 * after mount, so the server render and hydration are untouched. A minute timer and visibilitychange
 * catch sunrise and sunset in a tab left open, after sleep, and in a throttled background tab; a head
 * observer puts the day icon back if React or Next re-renders a link. In development, `?sun=day|night`
 * forces it, for checking.
 */
export function TabIcon() {
  useEffect(() => {
    const sync = () => {
      const forced = process.env.NODE_ENV === 'production' ? null : new URLSearchParams(location.search).get('sun');
      const day = forced ? forced === 'day' : isDaytimeInHyderabad(new Date());
      applyTabIcon(document.head.querySelectorAll('link[rel="icon"]'), day);
    };
    sync();
    const timer = setInterval(sync, 60_000);
    document.addEventListener('visibilitychange', sync);
    // Writing an unchanged link does nothing, so this settles after one pass.
    const observer = new MutationObserver(sync);
    observer.observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
      observer.disconnect();
    };
  }, []);
  return null;
}
