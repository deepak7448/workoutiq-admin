/* The admin's theme (user 2026-12-25): System (default, follows prefers-color-scheme), Light or Dark, saved in this
   browser. public/theme-init.js applies the saved choice before the first paint and follows the system setting
   live; this module reads, saves and applies a new choice. The stored value is untrusted: anything else is System. */
import { readJson, writeJson } from '@/shared/storage';

export type ThemeChoice = 'system' | 'light' | 'dark';
export const THEME_CHOICES: ThemeChoice[] = ['system', 'light', 'dark'];
const KEY = 'theme';

export function readThemeChoice(): ThemeChoice {
  const v = readJson<unknown>(KEY);
  return v === 'light' || v === 'dark' ? v : 'system';
}

/** The theme on screen for a choice: System follows the operating system's light / dark setting. */
export function resolveTheme(choice: ThemeChoice): 'light' | 'dark' {
  if (choice !== 'system') return choice;
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function saveThemeChoice(choice: ThemeChoice): void {
  writeJson(KEY, choice);
  document.documentElement.dataset.theme = resolveTheme(choice);
}
