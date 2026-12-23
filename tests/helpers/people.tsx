/* Helpers for the people & ops screen tests (dashboard, users, reports, subscriptions, config). */
import { render, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { expect } from 'vitest';
import { Providers } from '@/shared/layout/Providers';
import { getDb } from '../fake-api/store';

export const renderScreen = (ui: ReactElement) => render(<Providers>{ui}</Providers>);

/** Text of every toast on screen. */
export const toasts = () => document.querySelector('.toasts')?.textContent ?? '';
export async function expectToast(text: string) {
  await waitFor(() => expect(toasts()).toContain(text));
}

/** The fake backend's store (to assert what a change wrote, e.g. the audit log). */
export const db = () => getDb();
