'use client';
/* The theme switch in the top bar: System (follows the device), Light or Dark, saved in this browser. */
import { useState } from 'react';
import { t } from '@/shared/copy';
import { useHydrated } from '@/shared/hooks/useHydrated';
import { readThemeChoice, saveThemeChoice, THEME_CHOICES, type ThemeChoice } from '@/shared/lib/theme';
import { MenuButton } from '@/shared/ui/MenuButton';

const LABEL = { system: 'top_bar.theme_system', light: 'top_bar.theme_light', dark: 'top_bar.theme_dark' } as const;

export function ThemeMenu() {
  const hydrated = useHydrated();
  const [picked, setPicked] = useState<ThemeChoice | null>(null);
  // the saved choice lives in browser storage: read it only after hydration, so the server's HTML matches
  const choice = picked ?? (hydrated ? readThemeChoice() : 'system');
  const pick = (c: ThemeChoice) => { saveThemeChoice(c); setPicked(c); };
  return (
    <MenuButton iconOnly icon={`theme_${choice}`} label={t('top_bar.theme', { theme: t(LABEL[choice]) })}
      items={THEME_CHOICES.map((c) => ({ id: c, label: t(LABEL[c]), icon: `theme_${c}` as const, checked: c === choice, onSelect: () => pick(c) }))} />
  );
}
