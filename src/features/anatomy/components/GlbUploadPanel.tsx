'use client';
/* "Upload a {model} model": the GLB UploadField (Choose file, Use test file in the demo, progress, Cancel, checking)
   and, once the server has answered, the result: checks, errors, the diff with the live version and each mesh's
   result. The panel heading takes focus when the panel opens; the result takes focus when it arrives. */
import { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import { t } from '@/shared/copy';
import { IS_DEMO } from '@/shared/lib/api';
import type { UploadInput } from '@/shared/lib/api/types';
import { versionDiff, versionOf } from '@/shared/lib/domain/anatomy';
import { useAnnounce } from '@/shared/store/announce';
import { NoteBox } from '@/shared/ui/States';
import { UploadField } from '@/shared/ui/UploadField';
import type { ModelState } from '@/shared/types/admin';
import type { BodyModel, UploadLimits } from '@/shared/types/data';
import { CardTitle } from '@/shared/ui/Card';
import { glbResultView, modelLabel, type NameOf } from '../lib/view';
import { glbInput, type useGlbUpload } from '../lib/useGlbUpload';
import { GlbResult } from './GlbResult';

type TestFileFn = (model: BodyModel) => UploadInput;

/** Review tools' simulated test file (demo only), loaded when the panel is shown; follows the picked scenario. */
function useTestFile(): TestFileFn | null {
  const [fn, setFn] = useState<{ file: TestFileFn } | null>(null);
  const [, bump] = useState(0);
  useEffect(() => {
    if (!IS_DEMO) return;
    let live = true;
    let off: (() => void) | undefined;
    void import('@/shared/lib/api/mock/scenarios').then((m) => {
      if (!live) return;
      setFn({ file: (mm) => m.glbTestFile(mm) });
      off = m.subscribeScenarios(() => bump((n) => n + 1));
    });
    return () => { live = false; off?.(); };
  }, []);
  return fn?.file ?? null;
}

interface Props {
  model: BodyModel;
  md: ModelState;
  limits: UploadLimits;
  name: NameOf;
  upload: ReturnType<typeof useGlbUpload>;
  onReview: (version: number) => void;
}

export const GlbUploadPanel = forwardRef<HTMLHeadingElement, Props>(function GlbUploadPanel({ model, md, limits, name, upload, onReview }, headRef) {
  const say = useAnnounce();
  const testFile = useTestFile();
  const up = upload.up?.model === model ? upload.up : null;
  const resultRef = useRef<HTMLElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const maxMb = limits.glb.max_mb;

  const view = useMemo(() => {
    const r = up?.result;
    if (!r) return null;
    const dv = r.ok && r.version != null ? versionOf(md, r.version) : null;
    const live = dv && dv.status === 'draft' ? { diff: versionDiff(md, dv), mapping: dv.mapping } : undefined;
    return glbResultView(r, maxMb, name, live);
  }, [up?.result, md, maxMb, name]);

  // UploadField moves focus with its phase (Cancel, Checking, back to the file control after a cancel); the result
  // takes it when it arrives
  const phase = up?.phase;
  useEffect(() => {
    if (phase === 'done') { resultRef.current?.focus(); if (view) say(view.title); }
    // view is read when the result arrives only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, say]);

  const testName = testFile?.(model).facts.name;
  return (
    <section className="card sec" aria-labelledby="glb-h" ref={boxRef}>
      <CardTitle id="glb-h" tabIndex={-1} ref={headRef}>{t('anatomy.upload_title', { model: modelLabel(model) })}</CardTitle>
      <div className="ana-gap"><NoteBox icon="science">{t('anatomy.glb_file_note')}</NoteBox></div>
      <UploadField
        chooseLabel={t('anatomy.upload_choose')}
        accept={[...limits.glb.extensions, ...limits.glb.types].join(',')}
        hint={t('anatomy.upload_hint', { max_mb: maxMb })}
        phase={up?.phase === 'uploading' ? 'uploading' : up?.phase === 'checking' ? 'checking' : 'idle'}
        pct={up?.pct ?? 0}
        slow={up?.slow}
        progressText={(percent) => t('anatomy.upload_progress', { percent })}
        progressLabel={t('anatomy.upload_progress_label')}
        checkingText={t('anatomy.upload_checking')}
        cancelLabel={t('anatomy.upload_cancel')}
        onFile={(f) => void upload.start(model, glbInput(f))}
        onCancel={upload.cancel}
        onTestFile={testFile ? () => void upload.start(model, testFile(model)) : undefined}
      >
        {testName && !upload.busy && <p className="cap">{t('anatomy.test_file_line', { name: testName })}</p>}
        <div aria-live="polite">
          {up?.phase === 'cancelled' && <NoteBox icon="cancel">{t('anatomy.upload_cancelled')}</NoteBox>}
          {up?.phase === 'done' && up.result && view && <GlbResult ref={resultRef} view={view} file={up.result.file} onReview={onReview} version={up.result.version} />}
        </div>
      </UploadField>
    </section>
  );
});
