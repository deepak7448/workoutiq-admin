'use client';
/* A confirm step: title, one plain sentence, Cancel (quiet) + one confirm button (primary, or danger for
   destructive). The confirm runs through useAction, so busy / slow / offline / server error behave like every
   other action and the dialog stays open on failure (the error toast says what to do). */
import type { ReactNode } from 'react';
import { t } from '@/shared/copy';
import { useAction, type ActionResult, type ActionKind, type RunOptions } from '@/shared/hooks/useAction';
import type { ApiError } from '@/shared/lib/api/errors';
import { Button } from './Button';
import { Dialog } from './Dialog';
import type { IconName } from './Icon';

export interface ConfirmDialogProps<T> {
  open: boolean;
  /** Unique per screen (toast key, aria ids). */
  id: string;
  title: string;
  body: ReactNode;
  /** A warning shown and read before the body (e.g. lowered limits). */
  warning?: string;
  confirmLabel: string;
  danger?: boolean;
  icon?: IconName;
  kind?: ActionKind;
  onCancel: () => void;
  /** The server call. */
  run: (signal: AbortSignal) => Promise<T>;
  /** After success (close the dialog, toast "… saved"). */
  onDone: (data: T) => void;
  /** Non-network failures (conflict, validation) for the caller to show. */
  onError?: (e: ApiError) => void;
  /** Extra buttons between Cancel and confirm (e.g. Review draft). */
  extra?: ReactNode;
  /** Offline / server error toast text instead of the generic "Click {action} again". */
  errorText?: RunOptions['errorText'];
}

export function ConfirmDialog<T>({ open, id, title, body, warning, confirmLabel, danger, icon, kind = 'action', onCancel, run, onDone, onError, extra, errorText }: ConfirmDialogProps<T>) {
  const act = useAction(id);
  const confirm = async () => {
    const r: ActionResult<T> = await act.run(run, { kind, label: confirmLabel, errorText });
    if (r.ok) onDone(r.data);
    else if (r.error.kind !== 'offline' && r.error.kind !== 'server' && r.error.kind !== 'cancelled') onError?.(r.error);
  };
  return (
    <Dialog
      open={open}
      title={title}
      onClose={onCancel}
      alert={danger}
      status={act.statusSlot}
      description={typeof body === 'string' ? body : undefined}
      warning={warning}
      actions={<>
        <Button variant="quiet" onClick={onCancel}>{t('common.cancel')}</Button>
        {extra}
        <Button variant={danger ? 'danger' : 'primary'} icon={icon ?? (danger ? 'delete' : undefined)} onClick={confirm} {...act.buttonProps}>{confirmLabel}</Button>
      </>}
    >
      {typeof body === 'string' ? null : body}
    </Dialog>
  );
}
