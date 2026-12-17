import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { MediaDetail } from '@/features/media/components/MediaDetail';
import { MediaScreen } from '@/features/media/components/MediaScreen';
import { t, tn } from '@/shared/copy';
import { EXERCISES } from '@/shared/data';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { getApi } from '@/shared/lib/api';
import { setMode } from '@/shared/lib/api/connection';
import { devSignInAs } from '@/shared/lib/api/mock/server';
import { setScenario } from '@/shared/lib/api/mock/scenarios';
import type { StaffRole } from '@/shared/types/data';
import { nav } from './helpers/next';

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
    expect(await screen.findByText(tn('common.rows_count', EXERCISES.length))).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveTextContent(t('media.pending_note'));
    await user.selectOptions(screen.getByLabelText(t('media.filter_status')), 'ready');
    expect(await screen.findByText(t('media.empty_title'))).toBeInTheDocument();
  });
});

describe('media detail', () => {
  // the scenario is module state (Review tools): start each test from a valid file
  beforeEach(() => setScenario('media', 'valid'));
  it('test-file upload: progress, then Ready with a version; Replace keeps the earlier version', async () => {
    const user = userEvent.setup();
    await open();
    expect(slot('image')).toHaveTextContent(t('media.status_pending'));
    await user.click(within(slot('image')).getByRole('button', { name: t('common.use_test_file') }));
    expect(await within(slot('image')).findByRole('progressbar', { name: t('media.upload_progress_label') })).toBeInTheDocument();
    expect(within(slot('image')).getByRole('button', { name: t('media.upload_cancel') })).toBeInTheDocument();
    expect(await within(toasts()).findByText(t('media.toast_image_uploaded'), {}, { timeout: 4000 })).toBeInTheDocument();
    await waitFor(() => expect(slot('image')).toHaveTextContent(t('media.ready_file', { name: 'flat_bench_press_cover.jpg (simulated)' })));
    expect(slot('image')).toHaveTextContent(t('media.version_current'));
    await user.click(within(slot('image')).getByRole('button', { name: t('common.use_test_file') }));
    await waitFor(() => expect(within(slot('image')).getAllByRole('listitem')).toHaveLength(2), { timeout: 4000 });
    expect(slot('image')).toHaveTextContent(t('media.version_earlier'));
  });
  it('validation error under the control (too long video); slot marked Failed; nothing uploaded', async () => {
    const user = userEvent.setup();
    setScenario('media', 'too_long');
    await open();
    await user.click(within(slot('video')).getByRole('button', { name: t('common.use_test_file') }));
    expect(await within(slot('video')).findByText(t('media.error_video_too_long', { seconds: 95, max_seconds: 60 }))).toBeInTheDocument();
    await waitFor(() => expect(slot('video')).toHaveTextContent(t('media.status_failed')));
    expect((await getApi().media.get('flat_bench_press')).media.video.current).toBeNull();
  });
  it('a real file of the wrong type is rejected before any transfer', async () => {
    await open();
    const input = slot('image').querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => { fireEvent.change(input, { target: { files: [new File(['x'], 'cover.gif', { type: 'image/gif' })] } }); });
    expect(await within(slot('image')).findByText(t('media.error_image_type', { types: '.jpg, .jpeg, .png, .webp' }))).toBeInTheDocument();
  });
  it('Cancel stops the upload; nothing changes', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(within(slot('video')).getByRole('button', { name: t('common.use_test_file') }));
    await user.click(await within(slot('video')).findByRole('button', { name: t('media.upload_cancel') }));
    await waitFor(() => expect(within(slot('video')).queryByRole('progressbar')).toBeNull());
    expect((await getApi().media.get('flat_bench_press')).media.video.status).toBe('pending');
  });
  it('offline upload: one error toast', async () => {
    const user = userEvent.setup();
    await open();
    act(() => { setMode('offline'); });
    await user.click(within(slot('image')).getByRole('button', { name: t('common.use_test_file') }));
    expect(await within(toasts()).findByText(t('toast.upload_error_offline'))).toBeInTheDocument();
  });
  it('Remove: danger confirm, slot back to pending', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    const { mediaTestFile } = await import('@/shared/lib/api/mock/scenarios');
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
    expect(screen.queryByRole('button', { name: t('common.use_test_file') })).toBeNull();
    expect(document.querySelector('input[type="file"]')).toBeNull();
  });
});
