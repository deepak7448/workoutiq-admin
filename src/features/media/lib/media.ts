/* Exercise media helpers: status tags, a row's overall media status, the status filter's options, the slot's
   formats line and version list. Pure. */
import { t } from '@/shared/copy';
import type { UploadLimit } from '@/shared/types/data';
import type { ExerciseMedia, MediaFileVersion, MediaKind, MediaSlot, MediaStatus } from '@/shared/types/admin';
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

/** A row's two slots as one status: a failed upload needs a look first, then how many slots have a file. */
type Overall = 'pending' | 'partial' | 'ready' | 'failed';
const OVERALL_TAGS: Record<Overall, { icon: IconName; tone: TagTone }> = {
  pending: { icon: 'schedule', tone: 'neutral' },
  partial: { icon: 'pending', tone: 'warn' },
  ready: { icon: 'check_circle', tone: 'ok' },
  failed: { icon: 'error', tone: 'bad' },
};
export function overallTag(media: ExerciseMedia) {
  const statuses = [media.image.status, media.video.status];
  const ready = statuses.filter((s) => s === 'ready').length;
  const overall: Overall = statuses.includes('failed') ? 'failed' : ready === 2 ? 'ready' : ready === 1 ? 'partial' : 'pending';
  return { ...OVERALL_TAGS[overall], text: t(`media.overall_${overall}`) };
}

/** Current file first, then earlier ones (newest first). */
export function versionsOf(slot: MediaSlot): { file: MediaFileVersion; current: boolean }[] {
  return [
    ...(slot.current ? [{ file: slot.current, current: true }] : []),
    ...slot.history.map((file) => ({ file, current: false })),
  ];
}

/** The line under a slot's drop area: ".jpg, .png • Up to 5 MB • At least 600 px on the short side", from the
    server's upload limits. */
export function slotFormats(kind: MediaKind, lim: UploadLimit): string {
  const types = lim.extensions.join(', ');
  return kind === 'image'
    ? t('media.image_formats', { types, max_mb: lim.max_mb, min_px: lim.min_px ?? 0 })
    : t('media.video_formats', { types, max_mb: lim.max_mb, max_seconds: lim.max_seconds ?? 0 });
}
