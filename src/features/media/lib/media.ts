/* Exercise media helpers: status tags, filters, the slot's hint and its version list. Pure. */
import { t } from '@/shared/copy';
import type { MediaRow } from '@/shared/lib/api/types';
import type { MediaFileVersion, MediaKind, MediaSlot, MediaStatus } from '@/shared/types/admin';
import type { UploadLimit } from '@/shared/types/data';
import type { IconName } from '@/shared/ui/Icon';
import type { TagTone } from '@/shared/ui/Tag';

export type SlotShown = MediaStatus | 'uploading';
export const MEDIA_KINDS: MediaKind[] = ['image', 'video'];
export const STATUS_FILTERS: MediaStatus[] = ['pending', 'ready', 'failed'];

const TAGS: Record<SlotShown, { icon: IconName; tone: TagTone }> = {
  pending: { icon: 'hourglass_empty', tone: 'neutral' },
  uploading: { icon: 'upload', tone: 'neutral' },
  ready: { icon: 'check_circle', tone: 'ok' },
  failed: { icon: 'error', tone: 'bad' },
};
export const statusTag = (s: SlotShown) => ({ ...TAGS[s], text: t(`media.status_${s}`) });

export function filterMedia(rows: MediaRow[], q: string, status: string): MediaRow[] {
  const s = q.trim().toLowerCase();
  return rows.filter((r) => (!s || r.name.toLowerCase().includes(s)) && (!status || MEDIA_KINDS.some((k) => r.media[k].status === status)));
}

export function slotHint(kind: MediaKind, lim: UploadLimit): string {
  const types = lim.extensions.join(', ');
  return kind === 'image'
    ? t('media.image_hint', { types, max_mb: lim.max_mb, min_px: lim.min_px ?? 0 })
    : t('media.video_hint', { types, max_mb: lim.max_mb, max_seconds: lim.max_seconds ?? 0 });
}

/** Current file first, then earlier ones (newest first). */
export function versionsOf(slot: MediaSlot): { file: MediaFileVersion; current: boolean }[] {
  return [
    ...(slot.current ? [{ file: slot.current, current: true }] : []),
    ...slot.history.map((file) => ({ file, current: false })),
  ];
}
