/* Choosing a file in an upload control, as a person does (the <input type="file"> change). jsdom can't decode media,
   so the browser-side pixel / length checks are skipped unless a test supplies the facts. */
import { act, fireEvent } from '@testing-library/react';

export async function chooseFile(box: HTMLElement, name: string, type: string): Promise<void> {
  const input = box.querySelector('input[type="file"]') as HTMLInputElement;
  await act(async () => { fireEvent.change(input, { target: { files: [new File(['x'], name, { type })] } }); });
}

/** Dropping a file on an upload control's drop area, as a person dragging it from their desktop does. */
export async function dropFile(box: HTMLElement, name: string, type: string): Promise<void> {
  const area = box.querySelector('.drop-up') as HTMLElement;
  const files = [new File(['x'], name, { type })];
  await act(async () => { fireEvent.dragOver(area, { dataTransfer: { files } }); fireEvent.drop(area, { dataTransfer: { files } }); });
}
