'use client';
/* The editor's Media card (user mockup 2026-12-25): the image / video status with a link to Exercise media (versions,
   remove), and one drop zone that uploads an image or a video through the same checks and pipeline as Exercise
   media. A new exercise has no id yet and uploads go to /exercises/{id}/media, so the zone waits for the first save. */
import { useState } from 'react';
import { t } from '@/shared/copy';
import { useMediaUpload } from '@/shared/hooks/useMediaUpload';
import type { Lookups } from '@/shared/lib/api/types';
import { slotHint } from '@/shared/lib/mediaHint';
import { AppLink } from '@/shared/store/navGuard';
import { Card } from '@/shared/ui/Card';
import { FileDropZone } from '@/shared/ui/FileDropZone';
import { NoteBox, ProgressBar } from '@/shared/ui/States';
import { useCan } from '@/features/auth/components/Can';
import type { ExerciseDetail } from '../lib/load';
import { mediaSummary } from '../lib/options';

const MB = 1024 * 1024;
type Limits = Lookups['uploadLimits'];

function zoneProps(limits: Limits) {
  const types = [...limits.image.extensions, ...limits.video.extensions];
  const maxMb = Math.max(limits.image.max_mb, limits.video.max_mb);
  return {
    icon: 'image' as const, prompt: t('exercises.media_drop'), chooseLabel: t('exercises.media_choose'), extensions: types, maxBytes: maxMb * MB,
    typeError: t('exercises.media_type_error', { types: types.join(', ') }), sizeError: t('exercises.media_too_big', { max_mb: maxMb }),
    hint: `${slotHint('image', limits.image)} ${slotHint('video', limits.video)}`,
  };
}

function Uploader({ exerciseId, limits }: { exerciseId: string; limits: Limits }) {
  const up = useMediaUpload(exerciseId, limits, 'ex-media-up');
  const [file, setFile] = useState<File | null>(null);
  const onChange = async (f: File | null) => {
    if (!f) { up.cancel(); setFile(null); return; }
    setFile(f);
    const isImage = limits.image.extensions.some((x) => f.name.toLowerCase().endsWith(x));
    await up.upload(f, isImage ? 'image' : 'video');
    setFile(null);
  };
  return (
    <>
      <FileDropZone {...zoneProps(limits)} file={file} onChange={(f) => void onChange(f)} error={up.error} />
      {up.phase === 'uploading' && <ProgressBar label={t('media.upload_progress_label')} value={up.pct} text={t('media.upload_progress', { percent: up.pct })} />}
      {up.phase === 'checking' && <p className="st-busy" role="status">{t('media.status_uploading')}…</p>}
      {up.slow && <p className="st-slow">{t('common.slow_line_action')}</p>}
      <div aria-live="polite">{up.cancelled && <NoteBox icon="cancel">{t('media.upload_cancelled')}</NoteBox>}</div>
    </>
  );
}

export function ExerciseMediaCard({ detail }: { detail: ExerciseDetail }) {
  const canUpload = useCan('media', 'create');
  const e = detail.exercise;
  const limits = detail.lookups.uploadLimits;
  return (
    <Card className="card-form" icon="image" tone="neutral" title={t('exercises.sections.media')} titleId="ex-sec-media">
      <div className="stack tight">
        <p className="cap">
          {t('exercises.fields.media_status')}: {e ? mediaSummary(detail.media ?? undefined) : t('exercises.fields.media_pending')}
          {e && <> · <AppLink className="lnk" href={`/media/${e.id}`}>{t('exercises.fields.media_link')}</AppLink></>}
        </p>
        {!e && <FileDropZone {...zoneProps(limits)} hint={t('exercises.media_save_first')} file={null} onChange={() => undefined} disabled />}
        {e && canUpload && <Uploader exerciseId={e.id} limits={limits} />}
      </div>
    </Card>
  );
}
