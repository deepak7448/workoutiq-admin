/* The line under a media upload control: allowed types and limits (from lookups.uploadLimits). */
import { t } from '@/shared/copy';
import type { MediaKind } from '@/shared/types/admin';
import type { UploadLimit } from '@/shared/types/data';

export function slotHint(kind: MediaKind, lim: UploadLimit): string {
  const types = lim.extensions.join(', ');
  return kind === 'image'
    ? t('media.image_hint', { types, max_mb: lim.max_mb, min_px: lim.min_px ?? 0 })
    : t('media.video_hint', { types, max_mb: lim.max_mb, max_seconds: lim.max_seconds ?? 0 });
}
