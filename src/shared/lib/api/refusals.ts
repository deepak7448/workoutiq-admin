/* Why the server refused a file (API.md §19 reason codes) -> the admin's copy. Media uploads, the exercises CSV import
   and a refused video's notification all say it the same way. */
import type { CopyKey } from '@/shared/copy';

export type RefusedFile = 'image' | 'video' | 'csv';

const typeKey = (k: RefusedFile): CopyKey => (k === 'csv' ? 'import.error_type' : `media.error_${k}_type_short`);
const sizeKey = (k: RefusedFile): CopyKey => (k === 'csv' ? 'import.error_too_big' : `media.error_${k}_too_big_short`);

const REFUSED: Record<string, (kind: RefusedFile) => CopyKey> = {
  file_type_not_allowed: typeKey,
  file_too_large: sizeKey,
  payload_too_large: sizeKey,
  // an upload's reason carries no numbers, so these say it without them
  image_too_small: () => 'media.error_image_too_small_short',
  video_too_long: () => 'media.error_video_too_long_short',
  file_unreadable: () => 'errors.file_unreadable',
  file_has_hidden_content: () => 'errors.file_has_hidden_content',
  forbidden: () => 'errors.upload_forbidden',
  not_found: () => 'errors.upload_not_found',
  video_uploads_off: () => 'errors.video_uploads_off',
};

/** True when `reason` is a file refusal this module can word. */
export const isRefusal = (reason: string | null | undefined): reason is string => reason != null && reason in REFUSED;

export function refusedKey(kind: RefusedFile, reason: string | null | undefined): CopyKey {
  return isRefusal(reason) ? REFUSED[reason](kind) : 'errors.upload_failed';
}
