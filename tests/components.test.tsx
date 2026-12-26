import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { t } from '@/shared/copy';
import { PageHeader } from '@/shared/layout/PageHeader';
import { Providers } from '@/shared/layout/Providers';
import { fmtAgo, todayIst } from '@/shared/lib/format';
import { useAction } from '@/shared/hooks/useAction';
import { useToast } from '@/shared/store/toast';
import { Avatar } from '@/shared/ui/Avatar';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField } from '@/shared/ui/Field';
import { FilterChips } from '@/shared/ui/FilterChips';
import { NoValue } from '@/shared/ui/NoValue';
import { Pager, pageNumbers } from '@/shared/ui/Pager';
import { SearchField } from '@/shared/ui/SearchField';
import { SelectMenuField } from '@/shared/ui/SelectMenu';
import { TablePanel } from '@/shared/ui/TablePanel';
import { RelativeDate } from '@/shared/ui/RelativeDate';
import { SaveBar } from '@/shared/ui/SaveBar';
import { EmptyState, NoMatchState, Skeleton } from '@/shared/ui/States';
import { LinkTabs, Tabs } from '@/shared/ui/Tabs';
import { Tag } from '@/shared/ui/Tag';
import { setMode } from './fake-api/connection';

const wrap = (ui: React.ReactNode) => render(<Providers><div data-app-root>{ui}</div></Providers>);

describe('fields', () => {
  it('error: aria-invalid + aria-describedby pointing at help and error, visible required mark', () => {
    wrap(<TextField label="Name" required help="Shown in the app" error="Enter a name." />);
    const input = screen.getByLabelText(/Name/);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Shown in the app Enter a name.');
    expect(screen.getByText('Enter a name.').closest('.field-err')).not.toBeNull();
  });
});

describe('buttons', () => {
  it('offline turns the primary action secondary and points it at the offline banner', () => {
    setMode('offline');
    wrap(<Button variant="primary">Save</Button>);
    const b = screen.getByRole('button', { name: 'Save' });
    expect(b).toHaveClass('btn-secondary');
    expect(b).toHaveAttribute('aria-describedby', 'offbar-msg');
  });
  it('aria-disabled ignores clicks but stays focusable', async () => {
    const fn = vi.fn();
    wrap(<Button aria-disabled onClick={fn}>Go</Button>);
    await userEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(fn).not.toHaveBeenCalled();
  });
});

function DialogHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Open</button>
      <Dialog open={open} title="Delete exercise?" description="This can't be undone." onClose={() => setOpen(false)} actions={<><button type="button" onClick={() => setOpen(false)}>Cancel</button><button type="button">Delete</button></>}>
        <label>Type the name <input /></label>
      </Dialog>
    </>
  );
}

describe('action busy state', () => {
  function SaveDemo() {
    const act = useAction('demo');
    return <><Button {...act.buttonProps} onClick={() => void act.run(() => new Promise(() => undefined), { busy: 'Saving' })}>Save</Button>{act.statusSlot}</>;
  }
  it('busy: button is aria-busy, busy text is only announced (no visible line, user 2026-12-24)', async () => {
    wrap(<SaveDemo />);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('aria-busy', 'true');
    expect(document.querySelector('[data-slot="demo"]')).toBeNull();
    expect(await screen.findByText('Saving')).toHaveClass('sr-only');
  });
  it('busy: a spinner shows inside the button, in place of its icon, hidden from screen readers', async () => {
    function IconDemo() {
      const act = useAction('demo2');
      return <Button icon="login" {...act.buttonProps} onClick={() => void act.run(() => new Promise(() => undefined), { busy: 'Signing in' })}>Go</Button>;
    }
    wrap(<IconDemo />);
    const btn = screen.getByRole('button', { name: 'Go' });
    expect(btn.querySelector('.spin')).toBeNull();
    await userEvent.click(btn);
    const spin = btn.querySelector('.spin');
    expect(spin).not.toBeNull();
    expect(spin).toHaveAttribute('aria-hidden', 'true');
    expect(btn.querySelector('svg')).toBeNull();
  });
});

describe('dialog', () => {
  it('labelled + described, focus moves in, Tab is trapped, Escape closes, focus returns to the opener', async () => {
    const user = userEvent.setup();
    wrap(<DialogHarness />);
    const opener = screen.getByRole('button', { name: 'Open' });
    await user.click(opener);
    const dlg = screen.getByRole('dialog', { name: 'Delete exercise?' });
    expect(dlg).toHaveAttribute('aria-modal', 'true');
    // described by its intro sentence only, never the whole body (the field's label isn't read twice)
    expect(dlg).toHaveAccessibleDescription("This can't be undone.");
    expect(screen.getByLabelText('Type the name')).toHaveFocus();
    expect(document.querySelector('[data-app-root]')).toHaveAttribute('inert');
    await user.tab();
    await user.tab();
    expect(within(dlg).getByRole('button', { name: 'Delete' })).toHaveFocus();
    await user.tab();
    expect(screen.getByLabelText('Type the name')).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    await act(() => new Promise((r) => requestAnimationFrame(() => r(null))));
    expect(opener).toHaveFocus();
  });
});

function ToastHarness({ onUndo }: { onUndo?: () => void }) {
  const toast = useToast();
  return (
    <>
      <button type="button" onClick={() => toast.show('Saved', 'success')}>ok</button>
      <button type="button" onClick={() => toast.show("Couldn't save. You're offline.", 'error', { key: 'e' })}>err</button>
      <button type="button" onClick={() => toast.show('Moved to draft', 'success', { action: { label: t('toast.undo'), fn: onUndo ?? (() => undefined) } })}>undo</button>
    </>
  );
}

describe('toasts', () => {
  it('error is an alert, others are status; typed prefix; close button; no Retry', async () => {
    const user = userEvent.setup();
    wrap(<ToastHarness />);
    await user.click(screen.getByRole('button', { name: 'ok' }));
    await user.click(screen.getByRole('button', { name: 'err' }));
    await act(() => new Promise((r) => setTimeout(r, 50)));
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(`${t('toast.type_error')}: Couldn't save`);
    expect(screen.getAllByRole('status').some((s) => s.textContent?.includes('Saved'))).toBe(true);
    expect(screen.getAllByRole('button', { name: t('toast.dismiss') })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull();
  });
  it('at most 3, newest on top; same key replaces', async () => {
    const user = userEvent.setup();
    wrap(<ToastHarness />);
    for (let i = 0; i < 4; i++) await user.click(screen.getByRole('button', { name: 'ok' }));
    await user.click(screen.getByRole('button', { name: 'err' }));
    await user.click(screen.getByRole('button', { name: 'err' }));
    const toasts = document.querySelectorAll('.toast');
    expect(toasts).toHaveLength(3);
    expect(toasts[0]).toHaveAttribute('data-type', 'error');
    expect(document.querySelectorAll('.toast[data-type="error"]')).toHaveLength(1);
  });
  it('success hides after 8 s; an error after 10 s (user 2026-12-24: errors auto-hide too)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    wrap(<ToastHarness />);
    act(() => { screen.getByRole('button', { name: 'ok' }).click(); screen.getByRole('button', { name: 'err' }).click(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(8100); });
    expect(document.querySelectorAll('.toast')).toHaveLength(1);
    expect(document.querySelector('.toast')).toHaveAttribute('data-type', 'error');
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(document.querySelectorAll('.toast')).toHaveLength(0);
  });
  it('Undo runs its action and closes the toast', async () => {
    const user = userEvent.setup();
    const undo = vi.fn();
    wrap(<ToastHarness onUndo={undo} />);
    await user.click(screen.getByRole('button', { name: 'undo' }));
    await user.click(screen.getByRole('button', { name: t('toast.undo') }));
    expect(undo).toHaveBeenCalledOnce();
    expect(document.querySelectorAll('.toast')).toHaveLength(0);
  });
});

interface Row { id: string; name: string; sets: number }
const ROWS: Row[] = Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, name: `Exercise ${String(i).padStart(2, '0')}`, sets: (i * 7) % 5 }));
const COLS: Column<Row>[] = [
  { id: 'name', header: 'Name', cell: (r) => r.name, sortValue: (r) => r.name, rowHeader: true },
  { id: 'sets', header: 'Sets', cell: (r) => r.sets, sortValue: (r) => r.sets, num: true },
];

describe('pager', () => {
  it('page numbers: first, last, current ±1, "…" for gaps of two or more', () => {
    expect(pageNumbers(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageNumbers(1, 12)).toEqual([1, 2, '…', 12]);
    expect(pageNumbers(3, 12)).toEqual([1, 2, 3, 4, '…', 12]);
    // a gap that would hide one page shows it
    expect(pageNumbers(4, 12)).toEqual([1, 2, 3, 4, 5, '…', 12]);
    expect(pageNumbers(6, 12)).toEqual([1, '…', 5, 6, 7, '…', 12]);
    expect(pageNumbers(12, 12)).toEqual([1, '…', 11, 12]);
  });
  it('both modes use the same chevron buttons named Previous / Next; "Page X of Y" only without numbers', () => {
    const base = { total: 60, start: 1, end: 25, page: 1, pageCount: 3, hasPrev: false, hasNext: true, prev: vi.fn(), next: vi.fn() };
    const pageOf = t('pagination.page_of', { page: 1, pages: 3 });
    const checkArrows = () => {
      const prev = screen.getByRole('button', { name: t('pagination.prev') });
      const next = screen.getByRole('button', { name: t('pagination.next') });
      for (const b of [prev, next]) {
        expect(b).toHaveClass('icon-btn');
        expect(b.textContent).toBe('');
      }
      expect(prev).toHaveAttribute('aria-disabled', 'true');
      expect(next).not.toHaveAttribute('aria-disabled');
    };
    const { rerender } = wrap(<Pager pager={base} />);
    checkArrows(); // keyset: no numbers, so it says the page
    expect(screen.getByText(pageOf)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('pagination.page_n', { page: 1 }) })).toBeNull();
    rerender(<Providers><div data-app-root><Pager pager={{ ...base, goTo: vi.fn(), pageSize: 25, setPageSize: vi.fn() }} /></div></Providers>);
    checkArrows();
    expect(screen.queryByText(pageOf)).toBeNull();
    expect(screen.getByRole('button', { name: t('pagination.page_n', { page: 1 }) })).toHaveAttribute('aria-current', 'page');
    // the short visible label "Rows:", the full accessible name
    expect(screen.getByText(t('pagination.rows_short'))).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: t('pagination.rows_per_page') })).toBeInTheDocument();
  });
});

describe('data table', () => {
  it('sorts with aria-sort and paginates', async () => {
    const user = userEvent.setup();
    wrap(<DataTable label="Exercises" rows={ROWS} columns={COLS} rowKey={(r) => r.id} pageSize={10} />);
    const th = screen.getByRole('columnheader', { name: /Name/ });
    expect(th).toHaveAttribute('aria-sort', 'none');
    await user.click(within(th).getByRole('button'));
    expect(th).toHaveAttribute('aria-sort', 'ascending');
    await user.click(within(th).getByRole('button'));
    expect(th).toHaveAttribute('aria-sort', 'descending');
    expect(screen.getAllByRole('rowheader')[0]).toHaveTextContent('Exercise 29');
    expect(screen.getAllByRole('rowheader')).toHaveLength(10);
    await user.click(screen.getByRole('button', { name: t('pagination.next') }));
    expect(screen.getAllByRole('rowheader')[0]).toHaveTextContent('Exercise 19');
    expect(screen.getByText(t('pagination.range', { start: 11, end: 20, total: 30 }))).toBeInTheDocument();
  });
  it('empty and loading states', () => {
    const { rerender } = wrap(<DataTable label="Exercises" rows={[]} columns={COLS} rowKey={(r) => r.id} empty={<p>No exercises yet</p>} />);
    expect(screen.getByText('No exercises yet')).toBeInTheDocument();
    rerender(<Providers><div data-app-root><DataTable label="Exercises" rows={[]} columns={COLS} rowKey={(r) => r.id} loading /></div></Providers>);
    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true');
  });
  it('count line: "{n} rows" by default, or the screen\'s own noun (countKey)', () => {
    const { rerender } = wrap(<DataTable label="Exercises" rows={ROWS} columns={COLS} rowKey={(r) => r.id} />);
    expect(screen.getByText(t('common.rows_count', { n: 30 }))).toBeInTheDocument();
    rerender(<Providers><div data-app-root><DataTable label="Exercises" rows={ROWS.slice(0, 1)} columns={COLS} rowKey={(r) => r.id} countKey="users.count" /></div></Providers>);
    expect(screen.getByText(t('users.count_one'))).toBeInTheDocument();
  });
  it('a muted column is quieter; a number column is right-aligned (sized to its header in CSS)', () => {
    const cols: Column<Row>[] = [...COLS, { id: 'note', header: 'Note', cell: (r) => `n${r.id}`, muted: true }, { id: 'n', header: 'Sets', cell: () => 3, num: true }];
    wrap(<DataTable label="Exercises" rows={ROWS.slice(0, 1)} columns={cols} rowKey={(r) => r.id} />);
    const cells = screen.getAllByRole('cell');
    expect(cells.at(-2)).toHaveClass('muted');
    expect(cells.at(-1)).toHaveClass('num');
  });
});

describe('dates', () => {
  it('fmtAgo counts whole days: today, yesterday, days, weeks, months, years', () => {
    const today = '2026-12-24';
    expect(fmtAgo('2026-12-24T08:00:00+05:30', today)).toBe('today');
    expect(fmtAgo('2026-12-23', today)).toBe('yesterday');
    expect(fmtAgo('2026-12-19', today)).toBe('5 days ago');
    expect(fmtAgo('2026-12-03', today)).toBe('3 weeks ago');
    expect(fmtAgo('2026-09-04', today)).toBe('3 months ago');
    expect(fmtAgo('2025-06-01', today)).toBe('last year');
    expect(fmtAgo('not a date', today)).toBe('not a date');
  });
  it('RelativeDate: the relative words on screen, the full date in the tooltip and in the accessible text', () => {
    const day = todayIst();
    wrap(<RelativeDate value={day} />);
    const time = document.querySelector('time')!;
    expect(time).toHaveAttribute('dateTime', day);
    expect(time.getAttribute('title')).toMatch(/^\d{1,2} [A-Z][a-z]{2} \d{4}$/);
    expect(time).toHaveTextContent(`today, ${time.getAttribute('title')}`);
    expect(time.querySelector('.sr-only')).toHaveTextContent(time.getAttribute('title')!);
  });
});

describe('avatar and tags', () => {
  it('avatar: a large size for the profile header', () => {
    wrap(<Avatar name="Diya R." size="lg" />);
    expect(document.querySelector('.avatar')).toHaveClass('avatar-lg');
  });
  it('avatar: initials only, hidden from assistive tech (the name beside it is the text)', () => {
    wrap(<Avatar name="Meera K." />);
    const av = document.querySelector('.avatar')!;
    expect(av).toHaveTextContent('MK');
    expect(av).toHaveAttribute('aria-hidden', 'true');
  });
  it('gold is a tinted tone, like accent and violet', () => {
    wrap(<Tag icon="crown" tone="gold">Premium</Tag>);
    expect(screen.getByText('Premium').closest('.tag')).toHaveClass('tag-tint', 'tone-gold');
  });
});

describe('chips and tabs', () => {
  it('filter chips are toggle buttons', async () => {
    const user = userEvent.setup();
    const on = vi.fn();
    wrap(<FilterChips label="Status" value={['draft']} onChange={on} options={[{ value: 'draft', label: 'Draft' }, { value: 'pub', label: 'Published' }]} />);
    expect(screen.getByRole('button', { name: 'Draft' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Published' }));
    expect(on).toHaveBeenCalledWith(['pub']);
  });
  it('tabs move with arrow keys', async () => {
    const user = userEvent.setup();
    function H() { const [v, setV] = useState('a'); return <Tabs label="Views" idPrefix="t" value={v} onChange={setV} tabs={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} />; }
    wrap(<H />);
    screen.getByRole('tab', { name: 'A' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'B' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'B' })).toHaveFocus();
    await user.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'A' })).toHaveAttribute('aria-selected', 'true');
  });
  it('tabs are underline tabs (not the segmented control); link tabs share the look with aria-current', () => {
    wrap(<>
      <Tabs label="Views" idPrefix="t" value="a" onChange={() => undefined} tabs={[{ value: 'a', label: 'A' }]} />
      <LinkTabs label="Show" current="m" tabs={[{ value: 'm', label: 'Manifest', href: '/anatomy/manifest' }]} />
    </>);
    const list = screen.getByRole('tablist', { name: 'Views' });
    expect(list).toHaveClass('tabs');
    expect(list).not.toHaveClass('seg');
    expect(screen.getByRole('tab', { name: 'A' })).toHaveClass('tab');
    expect(screen.getByRole('link', { name: 'Manifest' })).toHaveClass('tab');
    expect(screen.getByRole('link', { name: 'Manifest' })).toHaveAttribute('aria-current', 'page');
  });
});

describe('loading skeletons and the empty state', () => {
  it('one skeleton per shape, laid out like the content: tiles + chart cards, a table, cards, a form card', () => {
    const { rerender } = wrap(<Skeleton shape="tiles" />);
    expect(document.querySelectorAll('.tiles .sk-tile')).toHaveLength(4);
    expect(document.querySelectorAll('.cols .sk-card .sk-chart')).toHaveLength(2);
    const at = (shape: 'list' | 'cards' | 'form') => rerender(<Providers><div data-app-root><Skeleton shape={shape} /></div></Providers>);
    at('list');
    expect(document.querySelectorAll('.sk-table .sk-tr')).toHaveLength(9);
    at('cards');
    expect(document.querySelectorAll('.sk-card > .card-head')).toHaveLength(2);
    at('form');
    expect(document.querySelectorAll('.sk-card .form-grid .sk-field')).toHaveLength(6);
  });
  it('empty state: an icon, one line, at most one action', () => {
    wrap(<EmptyState text="No foods yet" action={<Button>Add food</Button>} />);
    const box = screen.getByText('No foods yet').closest('.empty') as HTMLElement;
    expect(box.querySelector('.ico-tile svg')).toHaveAttribute('aria-hidden', 'true');
    expect(within(box).getAllByRole('button')).toHaveLength(1);
  });
  it('filtered-empty: the search icon, one line and its one Clear action', async () => {
    const user = userEvent.setup();
    const clear = vi.fn();
    wrap(<NoMatchState text="No foods match your search." clearLabel="Clear search" onClear={clear} />);
    const box = screen.getByText('No foods match your search.').closest('.empty') as HTMLElement;
    expect(box.querySelector('.ico-tile')).toBeInTheDocument();
    await user.click(within(box).getByRole('button', { name: 'Clear search' }));
    expect(clear).toHaveBeenCalledOnce();
  });
});

describe('table panel', () => {
  it('toolbar, table and pager in one card; the filters keep their labels (the select shows its label inside)', () => {
    const pager = { total: 30, start: 1, end: 25, page: 1, pageCount: 2, hasPrev: false, hasNext: true, prev: vi.fn(), next: vi.fn() };
    wrap(
      <TablePanel toolbar={<>
        <SearchField label="Search exercises" value="" onChange={vi.fn()} />
        <SelectMenuField filter label="Category" placeholder="All" options={[{ value: 'chest', label: 'Chest' }]} value="" onChange={vi.fn()} />
      </>}>
        <DataTable rows={[{ id: 'a' }]} columns={[{ id: 'id', header: 'ID', cell: (r: { id: string }) => r.id }]} rowKey={(r) => r.id} label="Things" />
        <Pager pager={pager} />
      </TablePanel>,
    );
    const panel = screen.getByRole('table', { name: 'Things' }).closest('.tpanel')!;
    expect(panel.querySelector('.tpanel-bar')).toContainElement(screen.getByLabelText('Search exercises'));
    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveTextContent('CategoryAll');
    expect(panel).toContainElement(screen.getByRole('navigation', { name: t('pagination.label') }));
    expect(screen.getByRole('button', { name: t('pagination.prev') })).toHaveClass('icon-btn');
  });
  it('without a toolbar it is just the card', () => {
    const { container } = wrap(<TablePanel><p>Rows</p></TablePanel>);
    expect(container.querySelector('.tpanel-bar')).toBeNull();
    expect(container.querySelector('.tpanel')).toHaveTextContent('Rows');
  });
  it('an empty value is a muted dash, read out as "None"', () => {
    const { container } = wrap(<NoValue />);
    const v = container.querySelector('.muted')!;
    expect(v.querySelector('[aria-hidden="true"]')).toHaveTextContent('—');
    expect(v.querySelector('.sr-only')).toHaveTextContent(t('common.none'));
  });
});

describe('save bar and page header', () => {
  it('Save bar: "Unsaved changes" only while the form differs from what is saved', () => {
    const { rerender } = wrap(<SaveBar dirty={false}><Button>Save</Button></SaveBar>);
    expect(screen.queryByText(t('common.unsaved_changes'))).toBeNull();
    rerender(<Providers><div data-app-root><SaveBar dirty><Button>Save</Button></SaveBar></div></Providers>);
    expect(screen.getByText(t('common.unsaved_changes'))).toBeInTheDocument();
  });
  it('page header with media is the profile card: avatar, one h1, the actions inside', () => {
    wrap(<PageHeader title="Diya R." media={<Avatar name="Diya R." size="lg" />} lead="diya.r@example.com" actions={<Button>Suspend</Button>} />);
    const header = screen.getByRole('heading', { level: 1, name: 'Diya R.' }).closest('header')!;
    expect(header).toHaveClass('ph', 'ph-card');
    expect(header.querySelector('.avatar-lg')).toBeInTheDocument();
    expect(within(header).getByRole('button', { name: 'Suspend' })).toBeInTheDocument();
  });
});

describe('upload field', () => {
  it('idle: labelled file input + hint; uploading: progress with %, Cancel; error under the control', async () => {
    const { UploadField } = await import('@/shared/ui/UploadField');
    const onFile = vi.fn();
    const onCancel = vi.fn();
    const base = { chooseLabel: 'Choose GLB', accept: '.glb', hint: 'GLB up to 40 MB', pct: 0, progressText: (p: number) => `Uploading ${p}%`, progressLabel: 'Upload progress', cancelLabel: 'Cancel upload', onFile, onCancel };
    const { rerender } = wrap(<UploadField {...base} phase="idle" error="This file isn't a .glb." />);
    const input = screen.getByLabelText('Choose GLB');
    expect(input).toHaveAttribute('type', 'file');
    expect(input).toHaveAccessibleDescription(/GLB up to 40 MB.*This file isn't a \.glb\./);
    await userEvent.upload(input, new File(['x'], 'm.glb', { type: 'model/gltf-binary' }));
    expect(onFile).toHaveBeenCalledOnce();
    rerender(<Providers><div data-app-root><UploadField {...base} phase="uploading" pct={42} /></div></Providers>);
    const bar = screen.getByRole('progressbar', { name: 'Upload progress' });
    expect(bar).toHaveAttribute('value', '42');
    expect(bar).toHaveAttribute('aria-valuetext', 'Uploading 42%');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel upload' }));
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
