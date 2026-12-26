'use client';
/* One file, picked or dropped (imports now; media uploads later). The real <input type="file"> is visually hidden and
   its <label> ("choose a file") is the keyboard and click path; dropping a file on the zone is an extra. The browser
   only refuses what it can tell (a wrong extension, too big); the server still decides by the bytes. Once picked,
   the file shows as a chip with a remove button, and a polite live line says which file was chosen. */
import { useId, useRef, useState, type DragEvent } from 'react';
import { t } from '@/shared/copy';
import { fmtSize } from '@/shared/lib/format';
import { IconButton } from './Button';
import { FieldError } from './Field';
import { Icon, type IconName } from './Icon';

export interface FileDropZoneProps {
  /** "Drag and drop your CSV file here, or" */
  prompt: string;
  /** The label-button after the prompt: "choose a file". */
  chooseLabel: string;
  hint: string;
  icon: IconName;
  /** Allowed extensions, e.g. ['.csv']. */
  extensions: string[];
  maxBytes: number;
  /** Said when the extension isn't allowed / the file is over maxBytes. */
  typeError: string;
  sizeError: string;
  file: File | null;
  onChange: (file: File | null) => void;
  /** A refusal from the caller (the server's answer). */
  error?: string;
  /** Nothing can be picked yet (the hint says why). */
  disabled?: boolean;
}

const MB = 1024 * 1024;
const hasExtension = (name: string, extensions: string[]) => extensions.some((x) => name.toLowerCase().endsWith(x));

export function FileDropZone(p: FileDropZoneProps) {
  const id = useId().replace(/:/g, '');
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [refused, setRefused] = useState<string>();
  const error = refused ?? p.error;

  const take = (file: File | undefined) => {
    if (!file) return;
    if (!hasExtension(file.name, p.extensions)) { setRefused(p.typeError); return; }
    if (file.size > p.maxBytes) { setRefused(p.sizeError); return; }
    setRefused(undefined);
    p.onChange(file);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (!p.disabled) take(e.dataTransfer.files[0]);
  };
  const remove = () => {
    setRefused(undefined);
    p.onChange(null);
    input.current?.focus(); // the chip's button is gone: focus goes back to the picker
  };

  return (
    <div className="drop-field">
      <div className="drop" data-over={(over && !p.disabled) || undefined} data-disabled={p.disabled || undefined}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}>
        <Icon name={p.icon} size="lg" />
        <p className="drop-prompt">
          {p.prompt}{' '}
          <input ref={input} id={`${id}-in`} className="file-in sr-only" type="file" accept={p.extensions.join(',')} disabled={p.disabled}
            aria-describedby={[`${id}-h`, error ? `${id}-e` : ''].filter(Boolean).join(' ')}
            onChange={(e) => { take(e.target.files?.[0]); e.target.value = ''; }} />
          <label htmlFor={`${id}-in`} className="drop-choose">{p.chooseLabel}</label>
        </p>
        <p className="help" id={`${id}-h`}>{p.hint}</p>
      </div>
      {p.file && (
        <div className="file-chip">
          <Icon name={p.icon} />
          <span className="file-chip-name">{p.file.name}</span>
          <span className="muted">{fmtSize(p.file.size / MB)}</span>
          <IconButton icon="close" label={t('upload.remove', { name: p.file.name })} onClick={remove} />
        </div>
      )}
      <p className="sr-only" aria-live="polite">{p.file ? t('upload.selected', { name: p.file.name, size: fmtSize(p.file.size / MB) }) : ''}</p>
      {error && <FieldError id={`${id}-e`}>{error}</FieldError>}
    </div>
  );
}
