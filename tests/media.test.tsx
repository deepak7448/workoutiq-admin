import { act, render, screen, waitFor, within } from '@testing-library/react';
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
import { chooseFile } from './helpers/upload';
import { rangeText } from './helpers/pages';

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
    expect(screen.getByRole('main')).toHaveTextContent(t('media.pending_note'));
    await user.selectOptions(screen.getByLabelText(t('media.filter_status')), 'ready');
    expect(await screen.findByText(t('media.empty_title'))).toBeInTheDocument();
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
  it('support: no upload or remove controls', async () => {
    await open('support');
    expect(document.querySelector('input[type="file"]')).toBeNull();
  });
});
