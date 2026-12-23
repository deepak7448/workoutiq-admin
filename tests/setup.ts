import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { __setApiForTests } from '@/shared/lib/api';
import { clearQueryCache } from '@/shared/lib/api/query';
import { ackSessionEnded } from '@/shared/lib/api/sessionEnd';
import { __resetSessionForTests } from '@/shared/lib/api/sessionStore';
import { resetConnection } from './fake-api/connection';
import { createFakeApi } from './fake-api/server';
import { resetDb } from './fake-api/store';
import { nav } from './helpers/next';

// Server-side tests (`@vitest-environment node`) have no DOM or browser storage.
const hasDom = typeof window !== 'undefined';

// jsdom has no layout: treat every element as rendered so focus helpers see it
if (hasDom) Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get() { return this.parentNode; } });
if (hasDom && !('inert' in HTMLElement.prototype)) {
  Object.defineProperty(HTMLElement.prototype, 'inert', {
    configurable: true,
    get() { return this.hasAttribute('inert'); },
    set(v: boolean) { if (v) this.setAttribute('inert', ''); else this.removeAttribute('inert'); },
  });
}

beforeEach(() => {
  if (!hasDom) return;
  localStorage.clear();
  sessionStorage.clear();
  // component tests talk to the test-only fake backend (tests/fake-api), fresh for each test
  __setApiForTests(createFakeApi());
  resetConnection();
  __resetSessionForTests();
  resetDb();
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
