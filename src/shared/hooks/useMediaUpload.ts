'use client';
/* Uploading one exercise image or video (API.md §19 media), shared by the Exercise media slots and the exercise
   editor's Media card: the file is checked against the upload limits first (a file the server would refuse isn't
   sent; the server checks again), then sent with progress, "Still working" and a checking phase; Cancel aborts it.
   A refusal is shown and announced; success is a toast. */
import { useRef, useState } from 'react';
import { t } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { getApi } from '@/shared/lib/api';
import { msgText } from '@/shared/lib/api/msg';
import type { Lookups } from '@/shared/lib/api/types';
import { validateMediaFile } from '@/shared/lib/domain/content';
import { probeFile } from '@/shared/lib/files';
import { useAnnounce } from '@/shared/store/announce';
import { useToast } from '@/shared/store/toast';
import type { MediaKind } from '@/shared/types/admin';
import type { UploadPhase } from '@/shared/ui/UploadField';

export function useMediaUpload(exerciseId: string, limits: Lookups['uploadLimits'], actionId: string) {
  const [phase, setPhase] = useState<UploadPhase>('idle');
  const [pct, setPct] = useState(0);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState('');
  const [cancelled, setCancelled] = useState(false);
  const cancelRef = useRef<AbortController | null>(null);
  const act = useAction(actionId);
  const toast = useToast();
  const say = useAnnounce();

  const refuse = (text: string) => { setError(text); say(text, true); };

  /** Resolves when the upload ends (done, refused, failed or cancelled). */
  const upload = async (file: File, kind: MediaKind) => {
    const facts = await probeFile(file, kind);
    const bad = validateMediaFile(kind, facts, limits[kind]);
    if (bad) { setCancelled(false); refuse(msgText(bad)); return; }
    const mine = new AbortController();
    cancelRef.current = mine;
    setError(''); setCancelled(false); setPct(0); setSlow(false); setPhase('uploading');
    const r = await act.run((signal) => getApi().media.upload(exerciseId, kind, { file, facts }, {
      signal: AbortSignal.any([signal, mine.signal]),
      onProgress: setPct, onSlow: () => setSlow(true), onChecking: () => setPhase('checking'),
    }), { kind: 'upload', busy: t('media.status_uploading') });
    if (cancelRef.current === mine) cancelRef.current = null;
    setPhase('idle'); setSlow(false);
    if (r.ok) { toast.show(t(kind === 'image' ? 'media.toast_image_uploaded' : 'media.toast_video_uploaded'), 'success'); return; }
    if (r.error.kind === 'cancelled') { setCancelled(true); return; }
    if (r.error.kind === 'validation' && r.error.msg) refuse(msgText(r.error.msg));
  };

  return { phase, pct, slow, error, cancelled, upload, cancel: () => cancelRef.current?.abort() };
}
