/* Choosing in a SelectMenu (the styled dropdown) as a person does: open the combobox, click the option by its text. */
import { screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

export async function choose(user: UserEvent, combobox: HTMLElement, option: string): Promise<void> {
  await user.click(combobox);
  await user.click(within(screen.getByRole('listbox')).getByRole('option', { name: option }));
}

/** The labels a SelectMenu offers (it opens and closes the list). */
export async function optionLabels(user: UserEvent, combobox: HTMLElement): Promise<string[]> {
  await user.click(combobox);
  const labels = within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent ?? '');
  await user.keyboard('{Escape}');
  return labels;
}
