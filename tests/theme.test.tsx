/* The admin theme (user 2026-12-25): System / Light / Dark, saved in this browser, untrusted when read back; the
   pre-paint script (public/theme-init.js) and the app agree; the top bar switch saves the choice. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { t } from '@/shared/copy';
import { useThemeOnScreen } from '@/shared/hooks/useThemeOnScreen';
import { ThemeMenu } from '@/shared/layout/ThemeMenu';
import { readThemeChoice, resolveTheme, saveThemeChoice } from '@/shared/lib/theme';

const KEY = 'wiq-admin.theme';
const INIT = readFileSync(join(__dirname, '../public/theme-init.js'), 'utf8');
const theme = () => document.documentElement.dataset.theme;

/** prefers-color-scheme: light when `light`; `flip` changes it and tells the listeners. */
function system(light: boolean) {
  const listeners: (() => void)[] = [];
  const mq = { matches: light, addEventListener: (_: string, fn: () => void) => listeners.push(fn), removeEventListener() {} };
  vi.stubGlobal('matchMedia', () => mq);
  return { flip: () => { mq.matches = !mq.matches; listeners.forEach((fn) => fn()); } };
}
// the file is a plain script: run it as the browser does
const runInit = () => new Function(INIT)();

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); delete document.documentElement.dataset.theme; });

describe('theme choice', () => {
  it('a saved choice persists and sets data-theme on <html>', () => {
    system(false);
    saveThemeChoice('light');
    expect(localStorage.getItem(KEY)).toBe('"light"');
    expect(readThemeChoice()).toBe('light');
    expect(theme()).toBe('light');
    saveThemeChoice('dark');
    expect(theme()).toBe('dark');
  });

  it('anything else in storage is System', () => {
    for (const bad of ['"purple"', 'not json', '42', '{"a":1}']) {
      localStorage.setItem(KEY, bad);
      expect(readThemeChoice()).toBe('system');
    }
  });

  it('System follows the operating system', () => {
    system(true);
    expect(resolveTheme('system')).toBe('light');
    system(false);
    expect(resolveTheme('system')).toBe('dark');
    expect(resolveTheme('light')).toBe('light');
  });
});

describe('public/theme-init.js (before the first paint)', () => {
  it('applies the saved choice; a bad value is System; System follows a live change', () => {
    system(false);
    localStorage.setItem(KEY, '"light"');
    runInit();
    expect(theme()).toBe('light');
    localStorage.setItem(KEY, '"<script>"');
    const os = system(false);
    runInit();
    expect(theme()).toBe('dark');
    os.flip();
    expect(theme()).toBe('light');
  });
});

describe('theme switch', () => {
  it('lists the three choices, ticks the current one and saves a pick', async () => {
    const user = userEvent.setup();
    system(false);
    render(<ThemeMenu />);
    await user.click(screen.getByRole('button', { name: t('top_bar.theme', { theme: t('top_bar.theme_system') }) }));
    expect(screen.getByRole('menuitemradio', { name: t('top_bar.theme_system') })).toHaveAttribute('aria-checked', 'true');
    await user.click(screen.getByRole('menuitemradio', { name: t('top_bar.theme_light') }));
    expect(theme()).toBe('light');
    expect(readThemeChoice()).toBe('light');
    expect(screen.getByRole('button', { name: t('top_bar.theme', { theme: t('top_bar.theme_light') }) })).toBeInTheDocument();
  });
});

describe('useThemeOnScreen', () => {
  it('follows <html data-theme> live; anything but light reads as dark', async () => {
    const { result } = renderHook(() => useThemeOnScreen());
    expect(result.current).toBe('dark');
    // the MutationObserver reports after a microtask
    await act(async () => { document.documentElement.dataset.theme = 'light'; await Promise.resolve(); });
    expect(result.current).toBe('light');
    await act(async () => { document.documentElement.dataset.theme = 'dark'; await Promise.resolve(); });
    expect(result.current).toBe('dark');
  });
});
