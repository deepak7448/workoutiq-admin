'use client';
/* One GLB upload at a time: type + size are checked before anything is sent (the API answers at once), then the
   transfer (progress, "Still working" after 10 s, Cancel), then the server checks the file's own object names:
   duplicates fail, anything else becomes a draft version. Offline / server failures are one error toast and the
   panel goes back to its controls. Leaving the screen aborts it. The file is untrusted: the browser only reads its
   name, type and size here; the API reads its bytes (parseGlbMeshNames: magic, version, JSON chunk) off the render
   path, after the size check. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { getApi } from '@/shared/lib/api';
import type { GlbUploadResult, UploadInput } from '@/shared/lib/api/types';
import { useToast } from '@/shared/store/toast';
import type { BodyModel } from '@/shared/types/data';

export type GlbPhase = 'uploading' | 'checking' | 'done' | 'cancelled';
export interface GlbUpload { model: BodyModel; phase: GlbPhase; pct: number; slow: boolean; result?: GlbUploadResult }

/** Name, type and size of a picked file (MB to 2 decimals so the limit check isn't rounded away). */
export function glbInput(file: File): UploadInput {
  return { file, facts: { name: file.name, type: file.type, size_mb: Math.round((file.size / 1048576) * 100) / 100 } };
}

export function useGlbUpload() {
  const act = useAction('glb-upload');
  const toast = useToast();
  const [up, setUp] = useState<GlbUpload | null>(null);
  const own = useRef<AbortController | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; own.current?.abort(); }; }, []);

  const busy = up?.phase === 'uploading' || up?.phase === 'checking';

  const start = useCallback(async (model: BodyModel, input: UploadInput) => {
    if (own.current) return;
    const c = new AbortController();
    own.current = c;
    toast.dismiss('act:glb-upload');
    setUp({ model, phase: 'uploading', pct: 0, slow: false });
    const patch = (p: Partial<GlbUpload>) => { if (own.current === c && alive.current) setUp((u) => (u ? { ...u, ...p } : u)); };
    const r = await act.run((signal) => {
      signal.addEventListener('abort', () => c.abort(), { once: true });
      return getApi().anatomy.uploadGlb(model, input, {
        signal: c.signal,
        onProgress: (pct) => patch({ pct }),
        onSlow: () => patch({ slow: true }),
        onChecking: () => patch({ phase: 'checking' }),
      });
    }, { kind: 'upload', label: t('anatomy.upload'), busy: t('anatomy.upload_progress', { percent: 0 }) });
    if (own.current !== c) return;
    own.current = null;
    if (!alive.current) return;
    if (r.ok) {
      setUp({ model, phase: 'done', pct: 100, slow: false, result: r.data });
      if (r.data.ok) toast.show(t('anatomy.toast_uploaded'));
    } else if (r.error.kind === 'cancelled' && c.signal.aborted) {
      // the panel's polite live region shows and announces "Upload cancelled" (announced once, not twice)
      setUp({ model, phase: 'cancelled', pct: 0, slow: false });
    } else setUp(null);
  }, [act, toast]);

  const cancel = useCallback(() => { own.current?.abort(); }, []);
  /** The result of a version that was published / deleted / rolled back goes away. */
  const dropFor = useCallback((model: BodyModel, version: number) => {
    setUp((u) => (u && u.model === model && u.result?.version === version ? null : u));
  }, []);
  const reset = useCallback(() => { if (!own.current) setUp(null); }, []);

  return { up, busy, start, cancel, dropFor, reset };
}
