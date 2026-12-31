'use client';
/* One media slot of an exercise (Image or Video, user mockup 2026-12-26): the head (icon tile, title, status), the
   current file as a labelled plate (the file itself isn't shown: the server keeps it private until the CDN,
   API.md §19; never an invented image), the drop area with the formats line (progress %, Cancel, "Still working",
   validation error under it), Remove, and the slot's versions (each upload is kept; the current one is shown). */
import { useRef, useState } from 'react';
import { t } from '@/shared/copy';
import { useMediaUpload } from '@/shared/hooks/useMediaUpload';
import { getApi } from '@/shared/lib/api';
import type { Lookups } from '@/shared/lib/api/types';
import { fmtDate, fmtSize } from '@/shared/lib/format';
import { staffName } from '@/shared/lib/people';
import { useToast } from '@/shared/store/toast';
import type { MediaKind, MediaSlot } from '@/shared/types/admin';
import { Button } from '@/shared/ui/Button';
import { CardHead } from '@/shared/ui/Card';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { NoteBox, PlaceholderPlate } from '@/shared/ui/States';
import { Tag } from '@/shared/ui/Tag';
import { UploadField } from '@/shared/ui/UploadField';
import { useCan } from '@/features/auth/components/Can';
import { slotFormats, statusTag, versionsOf } from '../lib/media';

interface Props { exerciseId: string; exerciseName: string; kind: MediaKind; slot: MediaSlot; lookups: Lookups }

const KIND = {
  image: { title: 'media.slot_image', icon: 'image', art: 'image', upload: 'media.upload_image', drop: 'media.drop_title_image' },
  video: { title: 'media.slot_video', icon: 'video', art: 'clapperboard', upload: 'media.upload_video', drop: 'media.drop_title_video' },
} as const;

export function MediaSlotCard({ exerciseId, exerciseName, kind, slot, lookups }: Props) {
  const canUpload = useCan('media', 'create');
  const canRemove = useCan('media', 'delete');
  const [confirm, setConfirm] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const { phase, pct, slow, error, cancelled, upload, cancel } = useMediaUpload(exerciseId, lookups.uploadLimits, `media-up-${kind}`);
  const toast = useToast();
  const lim = lookups.uploadLimits[kind];
  const k = KIND[kind];
  const title = t(k.title);

  const onFile = async (file: File) => {
    await upload(file, kind);
    // the control was replaced while uploading: focus goes back to the file picker
    requestAnimationFrame(() => box.current?.querySelector<HTMLInputElement>('input[type="file"]')?.focus());
  };

  const busy = phase !== 'idle';
  const shown = busy ? 'uploading' : slot.status;
  const tg = statusTag(shown);
  const currentFile = slot.status === 'ready' ? slot.current : null;
  const versions = versionsOf(slot);
  return (
    <section className="card" aria-labelledby={`slot-${kind}-h`} data-slot-kind={kind}>
      {/* the detail page shows Media pending with a clock (mockup); the list keeps its own chip icons */}
      <CardHead title={title} titleId={`slot-${kind}-h`} icon={k.icon} tone="accent"
        actions={<Tag icon={shown === 'pending' ? 'schedule' : tg.icon} tone={tg.tone}>{tg.text}</Tag>} />
      {currentFile && (slot.preview_url ? (
        <div className="media-preview">
          {kind === 'image'
            ? <img className="media-preview-el" src={slot.preview_url} alt={t('media.ready_file', { name: currentFile.file_name })} />
            : <video className="media-preview-el" src={slot.preview_url} controls preload="metadata" />}
          <span className="cap">{currentFile.file_name}</span>
        </div>
      ) : (
        <PlaceholderPlate icon={k.icon} title={t('media.ready_file', { name: currentFile.file_name })}>
          <span className="cap">{t('media.ready_no_preview')}</span>
        </PlaceholderPlate>
      ))}
      {!currentFile && !canUpload && <PlaceholderPlate icon={k.icon} title={t('media.status_pending')} />}
      <div ref={box} className="stack">
        {canUpload ? (
          <UploadField
            chooseLabel={currentFile ? t('media.replace') : t(k.upload)}
            empty={currentFile ? undefined : { icon: k.art, title: t(k.drop) }}
            accept={lim.extensions.join(',')} hint={slotFormats(kind, lim)} phase={phase} pct={pct} slow={slow}
            progressText={(p) => t('media.upload_progress', { percent: p })} progressLabel={t('media.upload_progress_label')}
            checkingText={t('media.status_uploading')} cancelLabel={t('media.upload_cancel')}
            onFile={(f) => void onFile(f)} onCancel={cancel}
            error={error} />
        ) : <p className="help drop-hint">{slotFormats(kind, lim)}</p>}
        <div aria-live="polite">{cancelled && phase === 'idle' && <NoteBox icon="cancel">{t('media.upload_cancelled')}</NoteBox>}</div>
        {canRemove && currentFile && !busy && (
          <div><Button variant="danger" icon="delete" onClick={() => setConfirm(true)}>{t('media.remove')}</Button></div>
        )}
      </div>
      <div className="media-versions stack">
        <h3 className="h3">{t('media.versions_count', { n: versions.length })}</h3>
        {versions.length ? (
          <ul className="ver-list">
            {versions.map(({ file, current }) => (
              <li key={file.version}>
                <span>{t('media.version_line', { version: file.version, name: file.file_name, size: fmtSize(file.size_mb) })}</span>
                {current ? <Tag icon="check_circle" tone="ok">{t('media.version_current')}</Tag> : <Tag icon="history">{t('media.version_earlier')}</Tag>}
                <span className="cap">{t('media.version_meta', { date: fmtDate(file.uploaded), by: staffName(lookups.people, file.by) })}</span>
              </li>
            ))}
          </ul>
        ) : <NoteBox>{t('media.versions_none')}</NoteBox>}
      </div>
      <ConfirmDialog open={confirm} id={`media-rm-${kind}`} danger title={t('media.remove_title', { slot: title.toLowerCase(), name: exerciseName })}
        body={t('media.remove_body')} confirmLabel={t('media.remove_confirm')} onCancel={() => setConfirm(false)}
        run={(signal) => getApi().media.remove(exerciseId, kind, { signal })}
        onDone={() => { setConfirm(false); toast.show(t('media.toast_removed'), 'success'); }} />
    </section>
  );
}
