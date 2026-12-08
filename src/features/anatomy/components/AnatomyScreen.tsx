'use client';
/* Anatomy models > Versions (prototype screen 6, spec §21 "upload male/female GLB, manage model versions").
   Header: Upload {model} GLB (accent unless a draft is waiting to publish). Body: the model / tab / version bar, the
   view-only note for roles that can't upload, the versions card and the upload panel. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '@/shared/copy';
import { useCan } from '@/features/auth/components/Can';
import { PageHeader } from '@/shared/layout/PageHeader';
import { draftVersions } from '@/shared/lib/domain/anatomy';
import { useGuardedNavigate } from '@/shared/store/navGuard';
import { Button } from '@/shared/ui/Button';
import { LoadState, NoteBox } from '@/shared/ui/States';
import type { BodyModel } from '@/shared/types/data';
import { anatomyHref } from '../lib/params';
import { useAnatomyBase, useAnatomyParams, useMuscleIndex, type AnatomyBase } from '../lib/useAnatomy';
import { useGlbUpload } from '../lib/useGlbUpload';
import { AnatomyControls } from './AnatomyControls';
import { GlbUploadPanel } from './GlbUploadPanel';
import { publishDialogFor, VersionDialogs, type VersionDialog } from './VersionDialogs';
import { VersionsCard } from './VersionsCard';

export function AnatomyScreen() {
  const { model, upload: openFromUrl } = useAnatomyParams();
  const q = useAnatomyBase();
  const canCreate = useCan('anatomy', 'create');
  const canPublish = useCan('anatomy', 'publish');
  const [open, setOpen] = useState(openFromUrl);
  const head = useRef<HTMLHeadingElement>(null);
  const focusPanel = useRef(openFromUrl);
  const hasDraft = q.data ? draftVersions(q.data.models[model]).length > 0 : false;

  // the panel heading takes focus once it is on screen (header button, or ?upload=1 from Manifest)
  useEffect(() => {
    if (!open || !focusPanel.current || !head.current) return;
    focusPanel.current = false;
    head.current.scrollIntoView?.({ block: 'start' });
    head.current.focus();
  });

  const openPanel = () => { focusPanel.current = true; setOpen(true); if (head.current) { head.current.scrollIntoView?.({ block: 'start' }); head.current.focus(); focusPanel.current = false; } };

  return (
    <div className="screen">
      <PageHeader
        title={t('anatomy.title')}
        actions={canCreate && (
          <Button variant={hasDraft && canPublish ? 'secondary' : 'primary'} icon="upload" onClick={openPanel}>
            {t(model === 'male' ? 'anatomy.upload_male' : 'anatomy.upload_female')}
          </Button>
        )}
      />
      <LoadState q={q} area="anatomy" shape="cards">
        {(d) => <VersionsBody d={d} model={model} canCreate={canCreate} open={open} headRef={head} />}
      </LoadState>
    </div>
  );
}

function VersionsBody({ d, model, canCreate, open, headRef }: { d: AnatomyBase; model: BodyModel; canCreate: boolean; open: boolean; headRef: React.Ref<HTMLHeadingElement> }) {
  const md = d.models[model];
  const { name } = useMuscleIndex(d.muscles);
  const go = useGuardedNavigate();
  const upload = useGlbUpload();
  const [dlg, setDlg] = useState<VersionDialog>(null);
  const onReview = useCallback((version: number) => go(anatomyHref('mesh', { model, version })), [go, model]);
  const onPublish = useCallback((version: number) => setDlg(publishDialogFor(md, version, name)), [md, name]);
  const onDelete = useCallback((version: number) => setDlg({ kind: 'delete', version }), []);
  const onRollback = useCallback(() => { const v = md.history[md.history.length - 1]; if (v != null) setDlg({ kind: 'rollback', version: v }); }, [md.history]);
  const { dropFor } = upload;
  const onVersionGone = useCallback((version: number) => dropFor(model, version), [dropFor, model]);

  return (
    <>
      <AnatomyControls tab="versions" model={model} md={md} picked={null} />
      {!canCreate && <div className="ana-gap"><NoteBox icon="visibility">{t('anatomy.view_only_note')}</NoteBox></div>}
      <VersionsCard model={model} md={md} people={d.lookups.people} onPublish={onPublish} onReview={onReview} onDelete={onDelete} onRollback={onRollback} />
      {canCreate && (open || upload.up?.model === model) && (
        <GlbUploadPanel ref={headRef} model={model} md={md} limits={d.lookups.uploadLimits} name={name} upload={upload} onReview={onReview} />
      )}
      <VersionDialogs dlg={dlg} setDlg={setDlg} model={model} md={md} onReview={onReview} onVersionGone={onVersionGone} />
    </>
  );
}
