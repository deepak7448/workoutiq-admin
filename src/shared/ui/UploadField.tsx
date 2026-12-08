'use client';
/* Upload control for GLB models, exercise images and videos. The real <input type="file"> is visually hidden and its
   <label> is the button (keyboard focus shows on the label). Phases:
     idle      Choose file (+ optional "Use test file" in the demo) and the hint line (types, size)
     uploading progress bar "Uploading {percent}%" + Cancel upload; "Still working" after 10 s
     checking  "Checking the file"
   Validation errors are shown by the caller under the control (`error`), and the result / version list as children.
   The caller runs the upload (api.anatomy.uploadGlb / api.media.upload) and feeds phase + pct back.
   Focus follows the phase (WCAG 2.4.3): each phase unmounts the previous controls, so when focus was on them (it is
   now on <body>) it moves to Cancel while uploading, the "Checking" line while checking, and back to the file
   control when the field is idle again (done, failed or cancelled). A caller may then move it on (to a result). */
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { t } from '@/shared/copy';
import { FieldError } from './Field';
import { Icon } from './Icon';
import { Button } from './Button';
import { ProgressBar } from './States';

export type UploadPhase = 'idle' | 'uploading' | 'checking';

export interface UploadFieldProps {
  /** Button text (anatomy.upload_choose, media.upload_image …). */
  chooseLabel: string;
  /** accept attribute, from upload_limits extensions (".glb", ".jpg,.png"). */
  accept: string;
  hint: string;
  phase: UploadPhase;
  pct: number;
  slow?: boolean;
  /** "Uploading {percent}%" key family: anatomy or media. */
  progressText: (pct: number) => string;
  progressLabel: string;
  checkingText?: string;
  cancelLabel: string;
  onFile: (file: File) => void;
  onCancel: () => void;
  /** Demo only: start an upload with the simulated test file picked in Review tools. */
  onTestFile?: () => void;
  error?: string;
  disabled?: boolean;
  children?: ReactNode;
}

export function UploadField(p: UploadFieldProps) {
  const id = useId().replace(/:/g, '');
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const prev = useRef(p.phase);
  const errId = `${id}-e`;
  useEffect(() => {
    if (prev.current === p.phase) return;
    prev.current = p.phase;
    const a = document.activeElement;
    if (a && a !== document.body && a.isConnected) return; // focus is somewhere the user put it: leave it
    const el = root.current;
    if (!el) return;
    if (p.phase === 'uploading') el.querySelector<HTMLButtonElement>('[data-upload-cancel]')?.focus();
    else if (p.phase === 'checking') el.querySelector<HTMLElement>('.st-busy')?.focus();
    else input.current?.focus();
  }, [p.phase]);
  return (
    <div className="upload" ref={root}>
      {p.phase === 'idle' && (
        <div className="row-x">
          <input
            ref={input}
            id={`${id}-in`}
            className="file-in sr-only"
            type="file"
            accept={p.accept}
            disabled={p.disabled}
            aria-describedby={[`${id}-h`, p.error ? errId : ''].filter(Boolean).join(' ')}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) p.onFile(f); }}
          />
          <label htmlFor={`${id}-in`} className="btn btn-secondary"><Icon name="folder_open" />{p.chooseLabel}</label>
          {p.onTestFile && <Button icon="science" onClick={p.onTestFile}>{t('common.use_test_file')}</Button>}
        </div>
      )}
      {p.phase === 'idle' && <p className="help" id={`${id}-h`}>{p.hint}</p>}
      {p.phase === 'uploading' && (
        <div className="stack tight">
          <ProgressBar label={p.progressLabel} value={p.pct} text={p.progressText(p.pct)} />
          {p.slow && <p className="st-slow">{t('common.slow_line_action')}</p>}
          <div><Button variant="quiet" icon="close" data-upload-cancel onClick={p.onCancel}>{p.cancelLabel}</Button></div>
        </div>
      )}
      {p.phase === 'checking' && <p className="st-busy" role="status" tabIndex={-1}><Icon name="hourglass_top" /><span>{p.checkingText ?? t('anatomy.upload_checking')}…</span></p>}
      {p.error && <FieldError id={errId}>{p.error}</FieldError>}
      {p.children}
    </div>
  );
}
