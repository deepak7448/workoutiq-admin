import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { __resetConnectionForTests } from '@/shared/lib/api/connection';
import { __resetSessionForTests } from '@/shared/lib/api/mock/server';
import { __setDbForTests } from '@/shared/lib/api/mock/store';
import { clearQueryCache } from '@/shared/lib/api/query';
import { ackSessionEnded } from '@/shared/lib/api/sessionEnd';
import { nav } from './helpers/next';

// jsdom has no layout: treat every element as rendered so focus helpers see it
Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get() { return this.parentNode; } });
if (!('inert' in HTMLElement.prototype)) {
  Object.defineProperty(HTMLElement.prototype, 'inert', {
    configurable: true,
    get() { return this.hasAttribute('inert'); },
    set(v: boolean) { if (v) this.setAttribute('inert', ''); else this.removeAttribute('inert'); },
  });
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  __resetConnectionForTests();
  __resetSessionForTests();
  __setDbForTests(null);
  clearQueryCache();
  ackSessionEnded();
  nav.path = '/dashboard';
  nav.push.mockClear();
  nav.replace.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
