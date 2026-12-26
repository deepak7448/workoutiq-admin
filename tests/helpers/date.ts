/* Picking a day in a DateField as a person does: open the calendar, page to the month, click the day. */
import { within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { t } from '@/shared/copy';

/** The open calendar of a DateField's button. */
export const calendarOf = (button: HTMLElement) => document.getElementById(button.getAttribute('aria-controls') ?? '')!;

export async function pickDate(user: UserEvent, button: HTMLElement, iso: string): Promise<void> {
  if (button.getAttribute('aria-expanded') !== 'true') await user.click(button);
  const cal = calendarOf(button);
  const month = iso.slice(0, 7);
  for (let i = 0; i < 60 && !cal.querySelector(`[data-day^="${month}"]:not([data-outside])`); i++) {
    const shown = cal.querySelector<HTMLElement>('[data-day]:not([data-outside])')!.dataset.day!.slice(0, 7);
    await user.click(within(cal).getByRole('button', { name: shown < month ? t('common.date_next_month') : t('common.date_prev_month') }));
  }
  await user.click(cal.querySelector<HTMLElement>(`[data-day="${iso}"]:not([data-outside]) button`)!);
}
