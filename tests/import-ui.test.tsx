/* The shared import pieces (FileDropZone, Disclosure, Checklist, BulkBar, ImportDialog) and the Exercises import's
   first step (user mockup 2026-12-25): Import waits for a file, drop / choose / remove, the server's template, the
   required columns. Against the test-only fake backend. */
import { createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExercisesScreen } from '@/features/exercises/components/ExercisesScreen';
import { t, tn } from '@/shared/copy';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { BulkBar } from '@/shared/ui/BulkBar';
import { Checklist } from '@/shared/ui/Checklist';
import { Disclosure } from '@/shared/ui/Disclosure';
import { FileDropZone } from '@/shared/ui/FileDropZone';
import { EXERCISES } from './fake-api/data';
import { devSignInAs } from './fake-api/server';
import { nav } from './helpers/next';
import { rangeText } from './helpers/pages';

const wrap = (ui: React.ReactNode) => render(<Providers><div data-app-root>{ui}</div></Providers>);
const csv = (name = 'exercises.csv', size = 10) => new File(['x'.repeat(size)], name, { type: 'text/csv' });

function Zone({ maxBytes = 100 }: { maxBytes?: number }) {
  const [file, setFile] = useState<File | null>(null);
  return <FileDropZone prompt="Drop here, or" chooseLabel="choose a file" hint="CSV only" icon="file_csv" extensions={['.csv']}
    maxBytes={maxBytes} typeError="Not a CSV" sizeError="Too big" file={file} onChange={setFile} />;
}

describe('FileDropZone', () => {
  it('choose: the file shows as a chip and is announced; remove clears it and focus goes back to the picker', async () => {
    const user = userEvent.setup();
    const { container } = wrap(<Zone />);
    const input = screen.getByLabelText('choose a file');
    await user.upload(input, csv());
    expect(container.querySelector('.file-chip')).toHaveTextContent('exercises.csv');
    expect(screen.getByText(t('upload.selected', { name: 'exercises.csv', size: '1 KB' }))).toHaveAttribute('aria-live', 'polite');
    await user.click(screen.getByRole('button', { name: t('upload.remove', { name: 'exercises.csv' }) }));
    expect(container.querySelector('.file-chip')).toBeNull();
    expect(input).toHaveFocus();
  });
  it('drop sets the file; a wrong extension or a file over the limit is refused with the given message', () => {
    const { container } = wrap(<Zone />);
    const zone = container.querySelector('.drop') as HTMLElement;
    const drop = (file: File) => {
      const e = createEvent.drop(zone);
      Object.defineProperty(e, 'dataTransfer', { value: { files: [file] } });
      fireEvent(zone, e);
    };
    drop(csv('report.pdf'));
    expect(screen.getByText('Not a CSV')).toBeInTheDocument();
    drop(csv('big.csv', 101));
    expect(screen.getByText('Too big')).toBeInTheDocument();
    drop(csv('ok.CSV'));
    expect(screen.queryByText('Too big')).toBeNull();
    expect(container.querySelector('.file-chip')).toHaveTextContent('ok.CSV');
  });
});

describe('Disclosure and Checklist', () => {
  it('a closed <details> with its summary; the checklist lists every item', () => {
    const { container } = wrap(<><Disclosure summary="Required columns (2)"><p>Body</p></Disclosure><Checklist items={['One', 'Two']} /></>);
    expect(container.querySelector('details')).not.toHaveAttribute('open');
    expect(container.querySelector('summary')).toHaveTextContent('Required columns (2)');
    expect(within(container.querySelector('.checklist') as HTMLElement).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['One', 'Two']);
  });
});

describe('BulkBar', () => {
  it('hidden at 0 (only the live count, visually hidden); at 1+ the count, Clear selection and the actions', async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    const bar = (n: number) => <BulkBar label="Bulk actions" countText={`${n} selected`} count={n} onClear={onClear}><button type="button">Go</button></BulkBar>;
    const { rerender } = wrap(bar(0));
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('0 selected')).toHaveClass('sr-only');
    rerender(<Providers><div data-app-root>{bar(2)}</div></Providers>);
    expect(screen.getByText('2 selected')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByRole('button', { name: 'Go' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t('common.clear_selection') }));
    expect(onClear).toHaveBeenCalled();
  });
});

describe('Exercises import, first step (ImportDialog)', () => {
  const created: string[] = [];
  const blobs: Blob[] = [];
  beforeEach(() => {
    URL.createObjectURL = vi.fn((b: Blob) => { blobs.push(b); return 'blob:x'; });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { created.push(this.download); });
  });
  afterEach(() => { vi.restoreAllMocks(); created.length = 0; blobs.length = 0; });

  const openImport = async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    nav.path = '/exercises';
    render(<Providers><AdminShell><ExercisesScreen /></AdminShell></Providers>);
    await screen.findByText(rangeText(EXERCISES.length));
    await user.click(screen.getByRole('button', { name: t('exercises.import_export') }));
    await user.click(screen.getByRole('menuitem', { name: t('exercises.import.action') }));
    return { user, dlg: screen.getByRole('dialog', { name: t('exercises.import.title') }) };
  };

  it('the lead, the true info note and requirements; Import waits for a file', async () => {
    const { user, dlg } = await openImport();
    expect(dlg).toHaveAccessibleDescription(t('exercises.import.lead'));
    expect(dlg).toHaveTextContent(t('exercises.import.info'));
    for (const k of ['req_header', 'req_update', 'req_create', 'req_preview'] as const) expect(dlg).toHaveTextContent(t(`exercises.import.${k}`));
    const start = within(dlg).getByRole('button', { name: t('import.start') });
    expect(start).toHaveAttribute('aria-disabled', 'true');
    await user.upload(within(dlg).getByLabelText(t('import.choose')), csv());
    expect(start).not.toHaveAttribute('aria-disabled');
    await user.click(within(dlg).getByRole('button', { name: t('upload.remove', { name: 'exercises.csv' }) }));
    expect(start).toHaveAttribute('aria-disabled', 'true');
  });

  it('Required columns (18): every column with its hint, and the ignored read-only ones', async () => {
    const { dlg } = await openImport();
    const details = dlg.querySelector('details') as HTMLElement;
    expect(details.querySelector('summary')).toHaveTextContent(tn('import.columns_title', 18));
    expect(details.querySelectorAll('dt')).toHaveLength(18);
    expect(details).toHaveTextContent(t('exercises.import.columns.difficulty'));
    expect(details).toHaveTextContent(t('import.read_only_note', { list: 'status, primary_muscles, secondary_muscles, image, video, updated' }));
  });

  it('Download CSV template saves the server\'s file: the export header and one example new row', async () => {
    const { user, dlg } = await openImport();
    await user.click(within(dlg).getByRole('button', { name: t('import.template') }));
    await waitFor(() => expect(created).toEqual(['exercises-template.csv']));
    const text = await blobs[0].text();
    const [header] = text.split('\r\n');
    expect(header.split(',')).toHaveLength(24);
    expect(header.startsWith('id,name,slug,')).toBe(true);
    expect(header.endsWith(',status,primary_muscles,secondary_muscles,image,video,updated')).toBe(true);
    expect(text).toContain(',Kettlebell floor press,kettlebell-floor-press,chest,');
  });
});
