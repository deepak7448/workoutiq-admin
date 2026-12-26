/* Choosing in a SearchPicker as a person does: type in the combobox, wait for the server's matches, click one. */
import { screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

export async function pickOption(user: UserEvent, combobox: HTMLElement, query: string, option: string): Promise<void> {
  await user.click(combobox);
  await user.clear(combobox);
  await user.type(combobox, query);
  const list = await screen.findByRole('listbox');
  await user.click(await within(list).findByRole('option', { name: option }, { timeout: 2000 }));
}
