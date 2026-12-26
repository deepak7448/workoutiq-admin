import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MediaDetail } from '@/features/media/components/MediaDetail';
import { MediaScreen } from '@/features/media/components/MediaScreen';
import { t } from '@/shared/copy';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { getApi } from '@/shared/lib/api';
import type { FileFacts } from '@/shared/lib/domain/content';
import type * as Files from '@/shared/lib/files';
import type { StaffRole } from '@/shared/types/data';
import { setMode } from './fake-api/connection';
import { devSignInAs } from './fake-api/server';
import { mediaTestFile } from './fake-api/scenarios';
import { EXERCISES } from './fake-api/data';
import { nav } from './helpers/next';
import { chooseFile, dropFile } from './helpers/upload';
import { rangeText } from './helpers/pages';
import { choose } from './helpers/choose';

// jsdom can't read a video's length: a test can say what the browser found in the chosen file
const probe = vi.hoisted(() => ({ facts: null as FileFacts | null }));
vi.mock('@/shared/lib/files', async (orig) => {
  const real = await orig<typeof Files>();
  return { probeFile: (f: File, k: 'image' | 'video') => (probe.facts ? Promise.resolve(probe.facts) : real.probeFile(f, k)) };
});
afterEach(() => { probe.facts = null; });

const show = (path: string, ui: ReactNode, role: StaffRole = 'admin') => {
  devSignInAs(role);
  nav.path = path;
  return render(<Providers><AdminShell>{ui}</AdminShell></Providers>);
};
const toasts = () => document.querySelector('.toasts') as HTMLElement;
const slot = (kind: 'image' | 'video') => document.querySelector(`[data-slot-kind="${kind}"]`) as HTMLElement;
const open = async (role: StaffRole = 'admin') => {
  show('/media/flat_bench_press', <MediaDetail id="flat_bench_press" />, role);
  await waitFor(() => expect(slot('image')).not.toBeNull());
};

describe('media list', () => {
  it('every exercise starts as Media pending; status filter + search', async () => {
    const user = userEvent.setup();
    show('/media', <MediaScreen />);
    expect(await screen.findByText(rangeText(EXERCISES.length))).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveTextContent(t('media.lead'));
    await choose(user, screen.getByRole('combobox', { name: t('media.filter_status') }), t('media.status_ready'));
    expect(await screen.findByText(t('media.empty_title'))).toBeInTheDocument();
  });
  it('columns: image and video chips, the overall Media status; no row selection', async () => {
    devSignInAs('admin');
    await getApi().media.upload('flat_bench_press', 'image', mediaTestFile('flat_bench_press', 'image'));
    show('/media', <MediaScreen />);
    await screen.findByText(rangeText(EXERCISES.length));
    const headers = screen.getAllByRole('columnheader').map((h) => h.textContent);
    expect(headers).toEqual([t('media.col_exercise'), t('media.col_image'), t('media.col_video'), t('media.col_status'), t('common.col_actions')]);
    expect(screen.queryByRole('checkbox')).toBeNull();
    const pendingRow = screen.getAllByRole('row')[1];
    expect(within(pendingRow).getAllByText(t('media.status_pending'))).toHaveLength(2);
    expect(pendingRow).toHaveTextContent(t('media.overall_pending'));
    await userEvent.setup().type(screen.getByLabelText(t('media.search_label')), 'Flat bench press');
    const row = await screen.findByRole('row', { name: /Flat bench press/ });
    await waitFor(() => expect(row).toHaveTextContent(t('media.overall_partial')));
    expect(row).toHaveTextContent(t('media.status_ready'));
  });
  it('tiles: exercises, images added, videos added, from the server summary', async () => {
    devSignInAs('admin');
    await getApi().media.upload('flat_bench_press', 'image', mediaTestFile('flat_bench_press', 'image'));
    show('/media', <MediaScreen />);
    await waitFor(() => expect(document.querySelector('.list-tiles .tile')).not.toBeNull());
    const tiles = document.querySelector('.list-tiles') as HTMLElement;
    const value = (label: string) => within(tiles).getByText(label).nextSibling;
    await waitFor(() => expect(value(t('media.tile_exercises'))).toHaveTextContent(String(EXERCISES.length)));
    expect(value(t('media.tile_images'))).toHaveTextContent('1');
    expect(value(t('media.tile_videos'))).toHaveTextContent('0');
  });
  it('row ⋯ menu: Open media, Open exercise, Muscle mapping; Open media goes to the detail page', async () => {
    const user = userEvent.setup();
    show('/media', <MediaScreen />);
    await screen.findByText(rangeText(EXERCISES.length));
    const first = screen.getAllByRole('row')[1];
    const name = within(first).getByRole('rowheader').textContent ?? '';
    const id = within(first).getByRole('link').getAttribute('href');
    await user.click(within(first).getByRole('button', { name: t('exercises.more_actions', { name }) }));
    const items = screen.getAllByRole('menuitem').map((i) => i.textContent);
    expect(items).toEqual([t('media.open_media'), t('media.open_exercise'), t('nav.mapping')]);
    await user.click(screen.getByRole('menuitem', { name: t('media.open_media') }));
    await waitFor(() => expect(nav.push).toHaveBeenLastCalledWith(id));
  });
});

describe('media detail', () => {
  it('upload: progress, then Ready with a version; Replace keeps the earlier version', async () => {
    await open();
    expect(slot('image')).toHaveTextContent(t('media.status_pending'));
    await chooseFile(slot('image'), 'cover.jpg', 'image/jpeg');
    expect(await within(slot('image')).findByRole('progressbar', { name: t('media.upload_progress_label') })).toBeInTheDocument();
    expect(within(slot('image')).getByRole('button', { name: t('media.upload_cancel') })).toBeInTheDocument();
    expect(await within(toasts()).findByText(t('media.toast_image_uploaded'), {}, { timeout: 4000 })).toBeInTheDocument();
    await waitFor(() => expect(slot('image')).toHaveTextContent(t('media.ready_file', { name: 'flat_bench_press_image_v1.webp' })));
    expect(slot('image')).toHaveTextContent(t('media.version_current'));
    await chooseFile(slot('image'), 'cover2.png', 'image/png');
    await waitFor(() => expect(within(slot('image')).getAllByRole('listitem')).toHaveLength(2), { timeout: 4000 });
    expect(slot('image')).toHaveTextContent(t('media.version_earlier'));
  });
  it('validation error under the control (too long video), checked before sending; nothing uploaded', async () => {
    probe.facts = mediaTestFile('flat_bench_press', 'video', 'too_long').facts;
    await open();
    await chooseFile(slot('video'), 'clip.mp4', 'video/mp4');
    expect(await within(slot('video')).findByText(t('media.error_video_too_long', { seconds: 95, max_seconds: 60 }))).toBeInTheDocument();
    expect(slot('video')).toHaveTextContent(t('media.status_pending'));
    expect((await getApi().media.get('flat_bench_press')).media.video.current).toBeNull();
  });
  it('a real file of the wrong type is rejected before any transfer', async () => {
    await open();
    await chooseFile(slot('image'), 'cover.gif', 'image/gif');
    expect(await within(slot('image')).findByText(t('media.error_image_type', { types: '.jpg, .jpeg, .png, .webp' }))).toBeInTheDocument();
  });
  it('Cancel stops the upload; nothing changes', async () => {
    const user = userEvent.setup();
    probe.facts = mediaTestFile('flat_bench_press', 'video').facts;
    await open();
    await chooseFile(slot('video'), 'clip.mp4', 'video/mp4');
    await user.click(await within(slot('video')).findByRole('button', { name: t('media.upload_cancel') }));
    await waitFor(() => expect(within(slot('video')).queryByRole('progressbar')).toBeNull());
    expect((await getApi().media.get('flat_bench_press')).media.video.status).toBe('pending');
  });
  it('offline upload: one error toast', async () => {
    await open();
    act(() => { setMode('offline'); });
    await chooseFile(slot('image'), 'cover.jpg', 'image/jpeg');
    expect(await within(toasts()).findByText(t('toast.upload_error_offline'))).toBeInTheDocument();
  });
  it('Remove: danger confirm, slot back to pending', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    await getApi().media.upload('flat_bench_press', 'image', mediaTestFile('flat_bench_press', 'image'));
    await open();
    await user.click(within(slot('image')).getByRole('button', { name: t('media.remove') }));
    const dlg = await screen.findByRole('alertdialog');
    await user.click(within(dlg).getByRole('button', { name: t('media.remove_confirm') }));
    expect(await within(toasts()).findByText(t('media.toast_removed'))).toBeInTheDocument();
    expect((await getApi().media.get('flat_bench_press')).media.image.status).toBe('pending');
  });
  it('support: read only, no drop area or upload / remove controls; the formats line stays', async () => {
    await open('support');
    expect(document.querySelector('input[type="file"]')).toBeNull();
    expect(document.querySelector('.drop-up')).toBeNull();
    expect(within(slot('image')).queryByRole('button')).toBeNull();
    expect(slot('image')).toHaveTextContent('MB');
  });
  it('page lead; the empty slot: drop area with title, prompt and the primary Upload button', async () => {
    await open();
    expect(screen.getByRole('main')).toHaveTextContent(t('media.detail_lead'));
    const area = slot('image').querySelector('.drop-up') as HTMLElement;
    expect(area).toHaveTextContent(t('media.drop_title_image'));
    expect(area).toHaveTextContent(t('upload.drop_prompt'));
    expect(area.querySelector('.btn-primary')).toHaveTextContent(t('media.upload_image'));
    expect(within(slot('image')).getByLabelText(t('media.upload_image'))).toHaveAttribute('type', 'file');
  });
  it('formats line is built from the server upload limits', async () => {
    devSignInAs('admin');
    const { uploadLimits: { image, video } } = await getApi().lookups();
    await open();
    expect(slot('image')).toHaveTextContent(t('media.image_formats', { types: image.extensions.join(', '), max_mb: image.max_mb, min_px: image.min_px ?? 0 }));
    expect(slot('video')).toHaveTextContent(t('media.video_formats', { types: video.extensions.join(', '), max_mb: video.max_mb, max_seconds: video.max_seconds ?? 0 }));
  });
  it('Versions (N): 0 with the empty note, then 1 after an upload', async () => {
    await open();
    expect(slot('image')).toHaveTextContent(t('media.versions_count', { n: 0 }));
    expect(slot('image')).toHaveTextContent(t('media.versions_none'));
    await chooseFile(slot('image'), 'cover.jpg', 'image/jpeg');
    await waitFor(() => expect(slot('image')).toHaveTextContent(t('media.versions_count', { n: 1 })), { timeout: 4000 });
    expect(slot('image')).not.toHaveTextContent(t('media.versions_none'));
  });
  it('drag over the area shows the drag-over state; leaving it clears it', async () => {
    await open();
    const area = slot('image').querySelector('.drop-up') as HTMLElement;
    fireEvent.dragOver(area);
    expect(area).toHaveAttribute('data-over');
    fireEvent.dragLeave(area);
    expect(area).not.toHaveAttribute('data-over');
  });
  it('dropping a file runs the same upload as choosing it: progress, then Ready', async () => {
    await open();
    await dropFile(slot('image'), 'cover.jpg', 'image/jpeg');
    expect(slot('image').querySelector('.drop-up')).toBeNull();
    expect(await within(slot('image')).findByRole('progressbar', { name: t('media.upload_progress_label') })).toBeInTheDocument();
    expect(await within(toasts()).findByText(t('media.toast_image_uploaded'), {}, { timeout: 4000 })).toBeInTheDocument();
    await waitFor(() => expect(slot('image')).toHaveTextContent(t('media.status_ready')));
    expect(within(slot('image')).getByLabelText(t('media.replace'))).toBeInTheDocument();
  });
  it('dropping a file of the wrong type shows the same error as choosing it', async () => {
    await open();
    await dropFile(slot('image'), 'cover.gif', 'image/gif');
    const error = t('media.error_image_type', { types: '.jpg, .jpeg, .png, .webp' });
    expect(await within(slot('image')).findByText(error)).toBeInTheDocument();
    expect((await getApi().media.get('flat_bench_press')).media.image.current).toBeNull();
  });
});
