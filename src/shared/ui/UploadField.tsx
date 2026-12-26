'use client';
/* Upload control for exercise images and videos: a dashed drop area (user mockup 2026-12-26). The real
   <input type="file"> is visually hidden and the whole area is its <label>, so a click anywhere opens the file
   chooser with no script; keyboard focus is on the input and shows on the button inside the area. Dropping a file
   calls the same onFile as choosing one (same checks, progress and errors). Phases:
     idle      the drop area and the hint line (types, size)
     uploading progress bar "Uploading {percent}%" + Cancel upload; "Still working" after 10 s
     checking  "Checking the file"
   Validation errors are shown under the control (`error`), and the result / version list as children.
   The caller runs the upload (api.media.upload) and feeds phase + pct back.
   Focus follows the phase (WCAG 2.4.3): each phase unmounts the previous controls, so when focus was on them (it is
   now on <body>) it moves to Cancel while uploading, the "Checking" line while checking, and back to the file
   control when the field is idle again (done, failed or cancelled). A caller may then move it on (to a result). */
import { useEffect, useId, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { t } from '@/shared/copy';
import { FieldError } from './Field';
import { Icon, type IconName } from './Icon';
import { Button } from './Button';
import { ProgressBar } from './States';

export type UploadPhase = 'idle' | 'uploading' | 'checking';

export interface UploadFieldProps {
  /** Button text (media.upload_image, media.replace …); also the file input's name. */
  chooseLabel: string;
  /** An empty slot's call to action: a large icon with a plus badge, a title, and the primary button. */
  empty?: { icon: IconName; title: string };
  /** accept attribute, from upload_limits extensions (".jpg,.png"). */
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
  error?: string;
  children?: ReactNode;
}

export function UploadField(p: UploadFieldProps) {
  const id = useId().replace(/:/g, '');
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const prev = useRef(p.phase);
  const [over, setOver] = useState(false);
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

  const onDragOver = (e: DragEvent) => {
    e.preventDefault(); // without this the browser opens the dropped file instead
    setOver(true);
  };
  // dragleave also fires when the pointer moves onto a child: only leave when it leaves the area
  const onDragLeave = (e: DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const file = e.dataTransfer.files[0];
    if (file) p.onFile(file);
  };

  return (
    <div className="upload" ref={root}>
      {p.phase === 'idle' && (
        <>
          <input
            ref={input}
            id={`${id}-in`}
            className="file-in sr-only"
            type="file"
            accept={p.accept}
            aria-label={p.chooseLabel}
            aria-describedby={[`${id}-h`, p.error ? errId : ''].filter(Boolean).join(' ')}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) p.onFile(f); }}
          />
          <label htmlFor={`${id}-in`} className="drop drop-up" data-over={over || undefined}
            onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}>
            {p.empty && (
              <>
                <span className="drop-art"><Icon name={p.empty.icon} /><Icon name="add_circle" className="drop-art-badge" /></span>
                <b className="drop-title">{p.empty.title}</b>
              </>
            )}
            <span className="drop-prompt">{t('upload.drop_prompt')}</span>
            {/* the empty slot's call to action is primary (mockup); Replace stays secondary */}
            <span className={`btn ${p.empty ? 'btn-primary' : 'btn-secondary'}`}><Icon name="upload" />{p.chooseLabel}</span>
          </label>
          <p className="help drop-hint" id={`${id}-h`}>{p.hint}</p>
        </>
      )}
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
