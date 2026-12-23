/* TEST-ONLY. Test files for media uploads, one per outcome (the prototype's sidebar "Upload result"). Each is named
   "(simulated)" and has an empty body plus its facts: name, type and size (and pixel size or length). */
import type { MediaKind } from '@/shared/types/admin';
import type { UploadInput } from '@/shared/lib/api/types';

export const MEDIA_SCENARIOS = ['valid', 'wrong_type', 'too_big', 'too_long', 'too_small'] as const;
export type MediaScenario = (typeof MEDIA_SCENARIOS)[number];

const MEDIA_FILES = {
  image: { valid: { ext: '.jpg', type: 'image/jpeg', size_mb: 1.2, px: 1080 }, wrong_type: { ext: '.gif', type: 'image/gif', size_mb: 0.8, px: 1080 }, too_big: { ext: '.png', type: 'image/png', size_mb: 9, px: 2400 }, too_small: { ext: '.jpg', type: 'image/jpeg', size_mb: 0.1, px: 400 } },
  video: { valid: { ext: '.mp4', type: 'video/mp4', size_mb: 38, seconds: 42 }, wrong_type: { ext: '.mov', type: 'video/quicktime', size_mb: 40, seconds: 42 }, too_big: { ext: '.mp4', type: 'video/mp4', size_mb: 160, seconds: 58 }, too_long: { ext: '.mp4', type: 'video/mp4', size_mb: 70, seconds: 95 } },
} as const;

/** The test image or video for an outcome. "Too small" only affects images, "too long" only videos. */
export function mediaTestFile(exerciseId: string, kind: MediaKind, scen: MediaScenario = 'valid'): UploadInput {
  let s: string = scen;
  if ((s === 'too_long' && kind === 'image') || (s === 'too_small' && kind === 'video')) s = 'valid';
  const f = (MEDIA_FILES[kind] as Record<string, { ext: string; type: string; size_mb: number; px?: number; seconds?: number }>)[s];
  return {
    file: new Blob([], { type: f.type }),
    facts: { name: `${exerciseId}${kind === 'image' ? '_cover' : '_demo'}${f.ext} (simulated)`, type: f.type, size_mb: f.size_mb, px: f.px ?? null, seconds: f.seconds ?? null },
  };
}
