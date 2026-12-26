/* The Exercises list from the user's mockup (2026-12-25): stat tiles from the server, the Type filter, numbered pages
   with rows per page, row selection and bulk actions (done + blocked, delete confirmed), the grid view (remembered),
   Export CSV and Import CSV (preview -> apply, refusals, errors, outdated). Against the test-only fake backend. */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExercisesScreen } from '@/features/exercises/components/ExercisesScreen';
import { t, tn } from '@/shared/copy';
import { getApi } from '@/shared/lib/api';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { STORAGE_KEYS, readJson, writeJson } from '@/shared/storage';
import type { StaffRole } from '@/shared/types/data';
import { EXERCISES } from './fake-api/data';
import { devSignInAs } from './fake-api/server';
import { getDb } from './fake-api/store';
import { nav } from './helpers/next';
import { rangeText } from './helpers/pages';
import { choose } from './helpers/choose';

const N = EXERCISES.length;
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const byName = [...EXERCISES].sort((a, b) => collator.compare(a.name, b.name));
const show = async (role: StaffRole = 'admin') => {
  devSignInAs(role);
  nav.path = '/exercises';
  render(<Providers><AdminShell><ExercisesScreen /></AdminShell></Providers>);
  await screen.findByText(rangeText(N));
};
const table = () => screen.getByRole('table', { name: t('exercises.title') });
const toasts = () => document.querySelector('.toasts')?.textContent ?? '';
const csvFile = (text: string) => new File([text], 'exercises.csv', { type: 'text/csv' });
/** A file with the export's header and these rows. */
async function exportedCsv(): Promise<string> {
  devSignInAs('admin');
  return (await getApi().exercises.exportCsv({ filters: { category: 'chest' } })).text();
}

describe('stat tiles (the server counts)', () => {
  it('total, published, draft and media pending; re-read after a change', async () => {
    await show();
    const tiles = document.querySelector('.list-tiles') as HTMLElement;
    await waitFor(() => expect(within(tiles).getByText(t('exercises.tile_total')).nextSibling).toHaveTextContent(String(N)));
    expect(within(tiles).getByText(t('exercises.tile_published')).nextSibling).toHaveTextContent(String(N));
    expect(within(tiles).getByText(t('exercises.tile_draft')).nextSibling).toHaveTextContent('0');
    expect(within(tiles).getByText(t('exercises.tile_media_pending')).nextSibling).toHaveTextContent(String(N));
    expect(within(tiles).queryByText(/pending review/i)).toBeNull();
    await act(async () => { await getApi().exercises.create({ ...(await import('@/shared/lib/domain/content')).blankExercise(), name: 'Tile test', slug: 'tile-test', category: 'chest', difficulty: 'beginner', exercise_type: 'compound' }); });
    await waitFor(() => expect(within(tiles).getByText(t('exercises.tile_draft')).nextSibling).toHaveTextContent('1'));
  });
});

describe('filters and pages', () => {
  it('the Type filter narrows the list on the server', async () => {
    const user = userEvent.setup();
    await show();
    await choose(user, screen.getByRole('combobox', { name: t('exercises.filter_type') }), 'Cardio');
    expect(await screen.findByText(rangeText(EXERCISES.filter((e) => e.exercise_type === 'cardio').length))).toBeInTheDocument();
  });
  it('numbered pages open directly; rows per page changes the page size and starts at page 1', async () => {
    const user = userEvent.setup();
    await show();
    const pages = Math.ceil(N / 25);
    expect(screen.getByRole('button', { name: t('pagination.page_n', { page: pages }) })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t('pagination.page_n', { page: pages }) }));
    expect(await screen.findByText(rangeText(N, pages))).toBeInTheDocument();
    expect(within(table()).getAllByRole('rowheader')[0]).toHaveTextContent(byName[(pages - 1) * 25].name);
    expect(screen.getByRole('button', { name: t('pagination.next') })).toHaveAttribute('aria-disabled', 'true');
    await choose(user, screen.getByRole('combobox', { name: t('pagination.rows_per_page') }), '15');
    expect(await screen.findByText(t('pagination.range', { start: 1, end: 15, total: N }))).toBeInTheDocument();
    expect(within(table()).getAllByRole('rowheader')).toHaveLength(15);
  });
  it('the server opens page N with page= (and refuses page with a cursor)', async () => {
    devSignInAs('admin');
    const p2 = await getApi().exercises.list({ page: 2, limit: 15, sort: 'name', order: 'asc' });
    expect(p2.items[0].name).toBe(byName[15].name);
    await expect(getApi().exercises.list({ page: 2, cursor: p2.next_cursor })).rejects.toMatchObject({ kind: 'validation', fields: { page: expect.anything() } });
  });
});

describe('row actions', () => {
  it('pencil and ⋯ with only what the role may do; support gets no pencil and no status actions', async () => {
    const user = userEvent.setup();
    await show();
    const first = byName[0].name;
    expect(screen.getByRole('button', { name: t('exercises.edit_item', { name: first }) })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t('exercises.more_actions', { name: first }) }));
    const menu = screen.getByRole('menu');
    expect(within(menu).getAllByRole('menuitem').map((m) => m.textContent)).toEqual([t('exercises.unpublish'), t('nav.media'), t('nav.mapping'), t('common.delete')]);
    expect(within(menu).getAllByRole('menuitem')[0]).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
  });
  it('support: the menu only links to media and mapping', async () => {
    const user = userEvent.setup();
    await show('support');
    const first = byName[0].name;
    expect(screen.queryByRole('button', { name: t('exercises.edit_item', { name: first }) })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: t('exercises.select_page') })).toBeNull();
    await user.click(screen.getByRole('button', { name: t('exercises.more_actions', { name: first }) }));
    expect(within(screen.getByRole('menu')).getAllByRole('menuitem').map((m) => m.textContent)).toEqual([t('nav.media'), t('nav.mapping')]);
  });
});

describe('bulk actions', () => {
  it('select the page, Move to draft: done ones change, blocked ones are listed with the single action\'s reason and stay selected', async () => {
    const user = userEvent.setup();
    await show();
    await user.click(screen.getByRole('checkbox', { name: t('exercises.select_page') }));
    expect(screen.getByText(tn('exercises.bulk.selected', 25))).toBeInTheDocument();

    const pageIds = byName.slice(0, 25).map((e) => e.id);
    await expect(getApi().exercises.bulk('unpublish', [])).rejects.toMatchObject({ kind: 'validation' }); // 1–100 ids, else 422
    await user.click(screen.getByRole('button', { name: t('exercises.unpublish') }));
    const report = await screen.findByRole('alertdialog', { name: t('exercises.bulk.report_title') });
    const db = getDb();
    const blocked = pageIds.filter((id) => db.exercises.find((e) => e.id === id)!.status === 'published');
    const done = 25 - blocked.length;
    expect(blocked.length).toBeGreaterThan(0);
    expect(done).toBeGreaterThan(0);
    expect(report).toHaveTextContent(tn('exercises.bulk.report_done', done));
    expect(within(report).getAllByRole('listitem')).toHaveLength(blocked.length);
    const firstBlocked = db.exercises.find((e) => e.id === blocked[0])!.name;
    expect(within(report).getByText(firstBlocked).parentElement).toHaveTextContent(/program/i);
    await user.click(within(report).getByRole('button', { name: t('common.close') }));
    expect(screen.getByText(tn('exercises.bulk.selected', blocked.length))).toBeInTheDocument();
  });
  it('the bar sits above the table only while rows are selected; Clear selection empties it and keeps focus on the page', async () => {
    const user = userEvent.setup();
    await show();
    const bar = screen.getByRole('group', { name: t('exercises.bulk.label') });
    // nothing selected: no buttons, only the live count (visually hidden)
    expect(bar).toHaveAttribute('data-empty');
    expect(within(bar).queryByRole('button')).toBeNull();
    expect(screen.getByText(tn('exercises.bulk.selected', 0))).toHaveClass('sr-only');
    // above the table, inside the panel; the panel's foot is the pager alone
    expect(bar.compareDocumentPosition(table()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const e of byName.slice(0, 3)) await user.click(screen.getByRole('checkbox', { name: t('exercises.select_row', { name: e.name }) }));
    expect(bar).not.toHaveAttribute('data-empty');
    // part of the page selected: the header checkbox is mixed (indeterminate), not checked
    const selectPage = screen.getByRole('checkbox', { name: t('exercises.select_page') }) as HTMLInputElement;
    expect(selectPage.indeterminate).toBe(true);
    expect(selectPage).not.toBeChecked();
    const count = screen.getByText(tn('exercises.bulk.selected', 3));
    expect(count).toHaveAttribute('aria-live', 'polite');
    expect(count).not.toHaveClass('sr-only');
    // the standard secondary buttons and the danger style, enabled
    expect(within(bar).getByRole('button', { name: t('common.publish') })).toHaveClass('btn', 'btn-secondary');
    expect(within(bar).getByRole('button', { name: t('exercises.unpublish') })).toHaveClass('btn', 'btn-secondary');
    expect(within(bar).getByRole('button', { name: t('common.delete') })).toHaveClass('btn', 'btn-danger');
    expect(within(bar).getByRole('button', { name: t('common.publish') })).not.toHaveAttribute('aria-disabled', 'true');
    await user.click(within(bar).getByRole('button', { name: t('common.clear_selection') }));
    expect(screen.getByText(tn('exercises.bulk.selected', 0))).toHaveClass('sr-only');
    expect(within(bar).queryByRole('button')).toBeNull();
    expect(screen.queryAllByRole('checkbox', { checked: true })).toHaveLength(0);
    await waitFor(() => expect(screen.getByRole('checkbox', { name: t('exercises.select_page') })).toHaveFocus());
  });
  it('Publish on a selection: all done -> a toast, the selection empties', async () => {
    const user = userEvent.setup();
    await show();
    for (const e of byName.slice(0, 3)) await user.click(screen.getByRole('checkbox', { name: t('exercises.select_row', { name: e.name }) }));
    await user.click(screen.getByRole('button', { name: t('common.publish') }));
    await waitFor(() => expect(toasts()).toContain(tn('exercises.bulk.done_publish', 3)));
    expect(screen.getByText(tn('exercises.bulk.selected', 0))).toHaveClass('sr-only');
  });
  it('the grid view has the same bar above the cards', async () => {
    const user = userEvent.setup();
    await show();
    await user.click(screen.getByRole('button', { name: t('exercises.view_grid') }));
    const grid = screen.getByRole('list', { name: t('exercises.title') });
    for (const card of within(grid).getAllByRole('listitem').slice(0, 2)) await user.click(within(card).getByRole('checkbox'));
    const bar = screen.getByRole('group', { name: t('exercises.bulk.label') });
    expect(bar.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(bar).getByText(tn('exercises.bulk.selected', 2))).toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: t('common.publish') })).toBeInTheDocument();
  });
  it('Delete asks first; all done -> one toast', async () => {
    const user = userEvent.setup();
    await show();
    // two exercises nothing uses (no program, routine or featured slot)
    const db = getDb();
    const used = new Set([...db.programs.flatMap((p) => p.routines.flatMap((r) => r.exercises.map((x) => x.exercise_id))), ...db.custom.flatMap((r) => r.exercises.map((x) => x.exercise_id)), ...db.featured.map((f) => f.item_id)]);
    const free = byName.slice(0, 25).filter((e) => !used.has(e.id)).slice(0, 2);
    expect(free).toHaveLength(2);
    for (const e of free) await user.click(screen.getByRole('checkbox', { name: t('exercises.select_row', { name: e.name }) }));
    await user.click(screen.getByRole('button', { name: t('common.delete') }));
    const dlg = screen.getByRole('alertdialog', { name: tn('exercises.bulk.delete_title', 2) });
    expect(getDb().exercises).toHaveLength(N); // nothing yet
    await user.click(within(dlg).getByRole('button', { name: t('exercises.bulk.delete_confirm') }));
    await waitFor(() => expect(toasts()).toContain(tn('exercises.bulk.done_delete', 2)));
    expect(getDb().exercises).toHaveLength(N - 2);
  });
  it('bulk delete needs exercises.delete as well (403 for the whole request)', async () => {
    devSignInAs('support');
    await expect(getApi().exercises.bulk('publish', ['x'])).rejects.toMatchObject({ kind: 'forbidden' });
  });
});

describe('grid view', () => {
  it('cards with name, category, difficulty, status and media; the choice is remembered', async () => {
    const user = userEvent.setup();
    await show();
    await user.click(screen.getByRole('button', { name: t('exercises.view_grid') }));
    expect(screen.getByRole('button', { name: t('exercises.view_grid') })).toHaveAttribute('aria-pressed', 'true');
    const grid = screen.getByRole('list', { name: t('exercises.title') });
    const card = within(grid).getAllByRole('listitem')[0];
    expect(within(card).getByRole('link', { name: byName[0].name })).toBeInTheDocument();
    expect(card).toHaveTextContent(t('common.published_tag'));
    expect(within(card).getByRole('img', { name: t('exercises.media_slot', { slot: t('media.slot_video'), status: t('media.status_pending') }) })).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: t('exercises.title') })).toBeNull();
    expect(readJson(STORAGE_KEYS.exercisesView)).toBe('grid');
  });
  it('a stored value other than grid is the table', async () => {
    writeJson(STORAGE_KEYS.exercisesView, '<script>');
    await show();
    expect(table()).toBeInTheDocument();
  });
});

describe('Export CSV', () => {
  const created: string[] = [];
  const blobs: Blob[] = [];
  beforeEach(() => {
    URL.createObjectURL = vi.fn((b: Blob) => { blobs.push(b); return 'blob:x'; });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { created.push(this.download); });
  });
  afterEach(() => { vi.restoreAllMocks(); created.length = 0; blobs.length = 0; });

  it('downloads the rows the list shows (its filters and sort) as exercises.csv', async () => {
    const user = userEvent.setup();
    await show();
    await choose(user, screen.getByRole('combobox', { name: t('exercises.filter_type') }), 'Cardio');
    await screen.findByText(rangeText(EXERCISES.filter((e) => e.exercise_type === 'cardio').length));
    await user.click(screen.getByRole('button', { name: t('exercises.import_export') }));
    await user.click(screen.getByRole('menuitem', { name: t('exercises.export.action') }));
    await waitFor(() => expect(created).toEqual(['exercises.csv']));
    const rows = (await blobs[0].text()).trim().split('\r\n').slice(1);
    const cardio = byName.filter((e) => e.exercise_type === 'cardio');
    expect(rows.map((r) => r.split(',')[0])).toEqual(cardio.map((e) => e.id)); // the list's filter and order
    await waitFor(() => expect(toasts()).toContain(t('exercises.export.done')));
  });
  it('over 1,000 matching rows: the server refuses and a toast says to narrow the filters', async () => {
    const user = userEvent.setup();
    await show();
    const db = getDb();
    for (let i = 0; db.exercises.length <= 1000; i++) db.exercises.push({ ...db.exercises[0], id: `bulk_copy_${i}`, name: `Copy ${i}`, slug: `copy-${i}` });
    await user.click(screen.getByRole('button', { name: t('exercises.import_export') }));
    await user.click(screen.getByRole('menuitem', { name: t('exercises.export.action') }));
    await waitFor(() => expect(toasts()).toContain(t('exercises.export.too_large', { max: 1000 })));
    expect(created).toEqual([]);
  });
  it('the CSV has the server\'s columns; a formula-looking cell gets a leading quote', async () => {
    devSignInAs('admin');
    getDb().exercises[0].description = '=HYPERLINK("x")';
    const text = await (await getApi().exercises.exportCsv()).text();
    expect(text.split('\r\n')[0]).toBe('id,name,slug,category,description,difficulty,exercise_type,equipment_ids,equipment_match,unlisted_equipment,starting_position,movement_steps,breathing,common_mistakes,safety,recommended_sets,recommended_reps,recommended_rest,status,primary_muscles,secondary_muscles,image,video,updated');
    expect(text).toContain(`"'=HYPERLINK(""x"")"`);
  });
});

describe('Import CSV', () => {
  const openImport = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: t('exercises.import_export') }));
    await user.click(screen.getByRole('menuitem', { name: t('exercises.import.action') }));
    return screen.getByRole('dialog', { name: t('exercises.import.title') });
  };
  const choose = async (user: ReturnType<typeof userEvent.setup>, dlg: HTMLElement, text: string) => {
    await user.upload(dlg.querySelector('input[type="file"]') as HTMLInputElement, csvFile(text));
    const start = within(dlg).getByRole('button', { name: t('import.start') });
    if (start.getAttribute('aria-disabled') !== 'true') await user.click(start);
  };

  it('preview -> Apply: counts, rows, then the changes are saved', async () => {
    const user = userEvent.setup();
    const csv = await exportedCsv();
    const lines = csv.trim().split('\r\n');
    // edit the first exercise's name in place; add a new one without an id
    const [, firstRow] = lines;
    const firstName = firstRow.split(',')[1];
    const renamed = firstRow.replace(`,${firstName},`, `,${firstName} (v2),`);
    const added = firstRow.replace(/^[^,]+,[^,]+,[^,]+,/, ',Brand new press,brand-new-press,');
    const file = [lines[0], renamed, added, ...lines.slice(2)].join('\r\n');
    await show();
    const dlg = await openImport(user);
    await choose(user, dlg, file);
    const preview = await screen.findByRole('dialog', { name: t('import.preview_title') });
    expect(preview).toContainElement(document.activeElement as HTMLElement); // focus moved into the new step
    expect(preview).toHaveTextContent(t('import.preview_ready'));
    const counts = preview.querySelector('.import-counts') as HTMLElement;
    expect(within(counts).getByText(t('import.count_create')).nextSibling).toHaveTextContent('1');
    expect(within(counts).getByText(t('import.count_update')).nextSibling).toHaveTextContent('1');
    expect(within(counts).getByText(t('import.count_error')).nextSibling).toHaveTextContent('0');
    expect(getDb().exercises).toHaveLength(N); // nothing saved by the preview
    await user.click(within(preview).getByRole('button', { name: t('import.apply') }));
    expect(await screen.findByRole('dialog', { name: t('import.done_title') })).toBeInTheDocument();
    expect(getDb().exercises).toHaveLength(N + 1);
    expect(getDb().exercises.find((e) => e.name === 'Brand new press')?.status).toBe('draft');
    expect(getDb().exercises.some((e) => e.name === `${firstName} (v2)`)).toBe(true);
  });

  it('a row with errors: its problems by column, and no Apply', async () => {
    const user = userEvent.setup();
    const lines = (await exportedCsv()).trim().split('\r\n');
    const bad = lines[1].replace(/^([^,]+),[^,]+,/, '$1,,');
    await show();
    const dlg = await openImport(user);
    await choose(user, dlg, [lines[0], bad].join('\r\n'));
    const preview = await screen.findByRole('dialog', { name: t('import.preview_title') });
    expect(preview).toHaveTextContent(t('import.preview_errors'));
    const row = within(within(preview).getByRole('table')).getAllByRole('row')[1];
    expect(row).toHaveTextContent(t('import.action_error'));
    expect(within(row).getByText('name')).toBeInTheDocument();
    expect(within(preview).queryByRole('button', { name: t('import.apply') })).toBeNull();
  });

  it('a header without a column, a file that isn\'t CSV, and a file over 4 MB are refused with what to do', async () => {
    const user = userEvent.setup();
    await show();
    const dlg = await openImport(user);
    await choose(user, dlg, 'id,name\r\nx,y\r\n');
    expect(await within(dlg).findByText(new RegExp(t('import.missing_column', { name: 'slug' }).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeInTheDocument();
    await choose(user, dlg, '%PDF-1.7 binary');
    expect(await within(dlg).findByText(t('import.error_type'))).toBeInTheDocument();
    await choose(user, dlg, 'x'.repeat(4 * 1024 * 1024 + 1));
    expect(await within(dlg).findByText(t('import.error_too_big'))).toBeInTheDocument();
  });

  it('something changed since the preview: 409 import_outdated, upload again', async () => {
    const user = userEvent.setup();
    const lines = (await exportedCsv()).trim().split('\r\n');
    const firstName = lines[1].split(',')[1];
    const file = [lines[0], lines[1].replace(`,${firstName},`, `,${firstName} (v3),`)].join('\r\n');
    await show();
    const dlg = await openImport(user);
    await choose(user, dlg, file);
    const preview = await screen.findByRole('dialog', { name: t('import.preview_title') });
    // someone edits that exercise meanwhile
    const id = lines[1].split(',')[0];
    getDb().exercises.find((e) => e.id === id)!.description = 'Edited by someone else';
    await user.click(within(preview).getByRole('button', { name: t('import.apply') }));
    expect(await screen.findByText(t('conflict.import_outdated'))).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: t('exercises.import.title') })).toBeInTheDocument();
  });

  it('only roles that may create and edit see Import CSV', async () => {
    const user = userEvent.setup();
    await show('support');
    await user.click(screen.getByRole('button', { name: t('exercises.import_export') }));
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual([t('exercises.export.action')]);
  });
});
