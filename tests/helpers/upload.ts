/* Choosing a file in an upload control, as a person does (the <input type="file"> change). jsdom can't decode media,
   so the browser-side pixel / length checks are skipped unless a test supplies the facts. */
import { act, fireEvent } from '@testing-library/react';

export async function chooseFile(box: HTMLElement, name: string, type: string): Promise<void> {
  const input = box.querySelector('input[type="file"]') as HTMLInputElement;
  await act(async () => { fireEvent.change(input, { target: { files: [new File(['x'], name, { type })] } }); });
}
