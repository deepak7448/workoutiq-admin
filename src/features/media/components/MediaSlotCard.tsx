'use client';
/* One media slot of an exercise (Image or Video, prototype 7a): status, a labelled plate (the file itself isn't
   shown: the server keeps it private until the CDN, API.md §19; never an invented image), the hint, the upload control (progress %, Cancel, "Still working", validation
   error under it), Remove, and the slot's versions (each upload is kept; the current one is shown). */
import { useRef, useState } from 'react';
import { t } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { getApi } from '@/shared/lib/api';
import { msgText } from '@/shared/lib/api/msg';
import type { Lookups, UploadInput } from '@/shared/lib/api/types';
import { validateMediaFile } from '@/shared/lib/domain/content';
import { probeFile } from '@/shared/lib/files';
import { fmtDate, fmtSize } from '@/shared/lib/format';
import { staffName } from '@/shared/lib/people';
import { useAnnounce } from '@/shared/store/announce';
import { useToast } from '@/shared/store/toast';
import type { MediaKind, MediaSlot } from '@/shared/types/admin';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { NoteBox, PlaceholderPlate } from '@/shared/ui/States';
import { Tag } from '@/shared/ui/Tag';
import { UploadField, type UploadPhase } from '@/shared/ui/UploadField';
import { useCan } from '@/features/auth/components/Can';
import { CardTitle } from '@/shared/ui/Card';
import { slotHint, statusTag, versionsOf } from '../lib/media';

interface Props { exerciseId: string; exerciseName: string; kind: MediaKind; slot: MediaSlot; lookups: Lookups }

export function MediaSlotCard({ exerciseId, exerciseName, kind, slot, lookups }: Props) {
  const canUpload = useCan('media', 'create');
  const canRemove = useCan('media', 'delete');
  const [phase, setPhase] = useState<UploadPhase>('idle');
  const [pct, setPct] = useState(0);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const cancelRef = useRef<AbortController | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const act = useAction(`media-up-${kind}`);
  const toast = useToast();
  const say = useAnnounce();
  const lim = lookups.uploadLimits[kind];
  const title = t(kind === 'image' ? 'media.slot_image' : 'media.slot_video');
  const refocus = () => requestAnimationFrame(() => box.current?.querySelector<HTMLInputElement>('input[type="file"]')?.focus());

  const refuse = (text: string) => { setError(text); say(text, true); };
  const upload = async (input: UploadInput) => {
    // checked here first, so a file the server would refuse isn't sent at all (the server checks again)
    const bad = validateMediaFile(kind, input.facts, lim);
    if (bad) { setCancelled(false); refuse(msgText(bad)); return; }
    const mine = new AbortController();
    cancelRef.current = mine;
    setError(''); setCancelled(false); setPct(0); setSlow(false); setPhase('uploading');
    const r = await act.run((signal) => getApi().media.upload(exerciseId, kind, input, {
      signal: AbortSignal.any([signal, mine.signal]),
      onProgress: setPct, onSlow: () => setSlow(true), onChecking: () => setPhase('checking'),
    }), { kind: 'upload', busy: t('media.status_uploading') });
    if (cancelRef.current === mine) cancelRef.current = null;
    setPhase('idle'); setSlow(false);
    refocus();
    if (r.ok) { toast.show(t(kind === 'image' ? 'media.toast_image_uploaded' : 'media.toast_video_uploaded'), 'success'); return; }
    // Cancel: say what happened (one polite announcement from the live region below)
    if (r.error.kind === 'cancelled') { setCancelled(true); return; }
    if (r.error.kind === 'validation' && r.error.msg) refuse(msgText(r.error.msg));
  };

  const onFile = async (file: File) => upload({ file, facts: await probeFile(file, kind) });

  const busy = phase !== 'idle';
  const tg = statusTag(busy ? 'uploading' : slot.status);
  const versions = versionsOf(slot);
  return (
    <section className="card" aria-labelledby={`slot-${kind}-h`} data-slot-kind={kind}>
      <div className="card-head">
        <CardTitle id={`slot-${kind}-h`}>{title}</CardTitle>
        <Tag icon={tg.icon} tone={tg.tone}>{tg.text}</Tag>
      </div>
      {slot.status === 'ready' && slot.current
        ? <PlaceholderPlate icon={kind === 'image' ? 'image' : 'movie'} title={t('media.ready_file', { name: slot.current.file_name })}><span className="cap">{t('media.ready_no_preview')}</span></PlaceholderPlate>
        : <PlaceholderPlate icon={kind === 'image' ? 'image' : 'movie'} title={t('media.status_pending')} />}
      <div ref={box} className="stack">
        {canUpload ? (
          <UploadField
            chooseLabel={slot.status === 'ready' ? t('media.replace') : t(kind === 'image' ? 'media.upload_image' : 'media.upload_video')}
            accept={lim.extensions.join(',')} hint={slotHint(kind, lim)} phase={phase} pct={pct} slow={slow}
            progressText={(p) => t('media.upload_progress', { percent: p })} progressLabel={t('media.upload_progress_label')}
            checkingText={t('media.status_uploading')} cancelLabel={t('media.upload_cancel')}
            onFile={(f) => void onFile(f)} onCancel={() => cancelRef.current?.abort()}
            error={error} />
        ) : <p className="help">{slotHint(kind, lim)}</p>}
        <div aria-live="polite">{cancelled && phase === 'idle' && <NoteBox icon="cancel">{t('media.upload_cancelled')}</NoteBox>}</div>
        {canRemove && slot.status === 'ready' && !busy && (
          <div><Button variant="danger" icon="delete" onClick={() => setConfirm(true)}>{t('media.remove')}</Button></div>
        )}
        <h3 className="h3">{t('media.versions_title')}</h3>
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
        ) : <p className="muted">{t('media.versions_none')}</p>}
      </div>
      <ConfirmDialog open={confirm} id={`media-rm-${kind}`} danger title={t('media.remove_title', { slot: title.toLowerCase(), name: exerciseName })}
        body={t('media.remove_body')} confirmLabel={t('media.remove_confirm')} onCancel={() => setConfirm(false)}
        run={(signal) => getApi().media.remove(exerciseId, kind, { signal })}
        onDone={() => { setConfirm(false); toast.show(t('media.toast_removed'), 'success'); }} />
    </section>
  );
}
