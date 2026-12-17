'use client';
/* Anatomy > Versions (prototype screen 6, spec §21 "upload GLB, manage model versions"; one body since 2026-12-15).
   Header: Upload GLB (accent unless a draft is waiting to publish). Body: the tab / version bar, the
   view-only note for roles that can't upload, the versions card and the upload panel. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '@/shared/copy';
import { useCan } from '@/features/auth/components/Can';
import { PageHeader } from '@/shared/layout/PageHeader';
import { draftVersions } from '@/shared/lib/domain/anatomy';
import { useGuardedNavigate } from '@/shared/store/navGuard';
import { Button } from '@/shared/ui/Button';
import { LoadState, NoteBox } from '@/shared/ui/States';
import { anatomyHref } from '../lib/params';
import { useAnatomyBase, useAnatomyParams, useMuscleIndex, type AnatomyBase } from '../lib/useAnatomy';
import { useGlbUpload } from '../lib/useGlbUpload';
import { AnatomyControls } from './AnatomyControls';
import { GlbUploadPanel } from './GlbUploadPanel';
import { publishDialogFor, VersionDialogs, type VersionDialog } from './VersionDialogs';
import { VersionsCard } from './VersionsCard';

export function AnatomyScreen() {
  const { upload: openFromUrl } = useAnatomyParams();
  const q = useAnatomyBase();
  const canCreate = useCan('anatomy', 'create');
  const canPublish = useCan('anatomy', 'publish');
  const [open, setOpen] = useState(openFromUrl);
  const head = useRef<HTMLHeadingElement>(null);
  const focusPanel = useRef(openFromUrl);
  const hasDraft = q.data ? draftVersions(q.data.model).length > 0 : false;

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
            {t('anatomy.upload')}
          </Button>
        )}
      />
      <LoadState q={q} area="anatomy" shape="cards">
        {(d) => <VersionsBody d={d} canCreate={canCreate} open={open} headRef={head} />}
      </LoadState>
    </div>
  );
}

function VersionsBody({ d, canCreate, open, headRef }: { d: AnatomyBase; canCreate: boolean; open: boolean; headRef: React.Ref<HTMLHeadingElement> }) {
  const md = d.model;
  // D-22: no GLB limit in the data means no GLB uploads, so the panel stays closed
  const glbLimit = d.lookups.uploadLimits.glb;
  const { name } = useMuscleIndex(d.muscles);
  const go = useGuardedNavigate();
  const upload = useGlbUpload();
  const [dlg, setDlg] = useState<VersionDialog>(null);
  const onReview = useCallback((version: number) => go(anatomyHref('mesh', { version })), [go]);
  const onPublish = useCallback((version: number) => setDlg(publishDialogFor(md, version, name)), [md, name]);
  const onDelete = useCallback((version: number) => setDlg({ kind: 'delete', version }), []);
  const onRollback = useCallback(() => { const v = md.history[md.history.length - 1]; if (v != null) setDlg({ kind: 'rollback', version: v }); }, [md.history]);

  return (
    <>
      <AnatomyControls tab="versions" md={md} picked={null} />
      {!canCreate && <div className="ana-gap"><NoteBox icon="visibility">{t('anatomy.view_only_note')}</NoteBox></div>}
      <VersionsCard md={md} people={d.lookups.people} onPublish={onPublish} onReview={onReview} onDelete={onDelete} onRollback={onRollback} />
      {canCreate && glbLimit && (open || upload.up) && (
        <GlbUploadPanel ref={headRef} md={md} limit={glbLimit} name={name} upload={upload} onReview={onReview} />
      )}
      <VersionDialogs dlg={dlg} setDlg={setDlg} md={md} onReview={onReview} onVersionGone={upload.dropFor} />
    </>
  );
}
