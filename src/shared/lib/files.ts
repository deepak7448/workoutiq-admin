/* Facts about a file the user picked, read in the browser before upload. Pixel size and video length are best
   effort (a file the browser can't decode just skips that check; the server re-checks everything). */
import type { FileFacts } from '@/shared/lib/domain/content';
import { bytesToMb } from '@/shared/lib/format';

async function imagePx(file: Blob): Promise<number | null> {
  if (typeof createImageBitmap !== 'function') return null;
  try {
    const bmp = await createImageBitmap(file);
    const px = Math.min(bmp.width, bmp.height);
    bmp.close();
    return px;
  } catch {
    return null;
  }
}

function videoSeconds(file: Blob, timeoutMs = 4000): Promise<number | null> {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') return Promise.resolve(null);
  return new Promise((resolve) => {
    const v = document.createElement('video');
    const url = URL.createObjectURL(file);
    const done = (s: number | null) => { clearTimeout(h); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); resolve(s); };
    const h = setTimeout(() => done(null), timeoutMs);
    v.preload = 'metadata';
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? Math.round(v.duration) : null);
    v.onerror = () => done(null);
    v.src = url;
  });
}

export async function probeFile(file: File, kind: 'image' | 'video'): Promise<FileFacts> {
  const facts: FileFacts = { name: file.name, type: file.type, size_mb: bytesToMb(file.size) };
  if (kind === 'image' && file.type.startsWith('image/')) facts.px = await imagePx(file);
  if (kind === 'video' && file.type.startsWith('video/')) facts.seconds = await videoSeconds(file);
  return facts;
}

/** Saves a file the server sent (the exercises CSV) under `name`; the object URL is released afterwards. */
export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
