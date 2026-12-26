'use client';
/* The theme on screen ('light' | 'dark'), following <html data-theme> live (theme-init.js and lib/theme.ts set it).
   For code that reads colours once, like the 3D viewer's stage, and must start again when the theme changes. */
import { useSyncExternalStore } from 'react';

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

const read = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

export function useThemeOnScreen(): 'light' | 'dark' {
  // the server render has no theme: dark first (the admin's default look)
  return useSyncExternalStore(subscribe, read, () => 'dark');
}
