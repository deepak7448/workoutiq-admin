'use client';
/* One hook for every server action a staff member starts (Save, Publish, Suspend, Upload …), same pattern as the
   prototype's simAct():
   - while it runs the button is aria-busy + aria-disabled and a "Saving…" line shows (StatusSlot); after 10 s a
     "Still working" line; a click while slow restarts it;
   - offline / server failures show ONE error toast (no Retry button) that says what to do; the button keeps focus
     and points aria-describedby at the toast's message until it is dismissed;
   - validation / conflict / not-found errors come back to the caller to show inline (field errors, blocked dialog);
   - forbidden (a stale screen after a role change) shows the access line; unauthenticated signs out;
   - leaving the screen aborts it: nothing happens behind the user's back. */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { t, tk } from '@/shared/copy';
import { getApi } from '@/shared/lib/api';
import { ApiError } from '@/shared/lib/api/errors';
import { SLOW_LINE_AFTER_MS } from '@/shared/lib/api/connection';
import { useToast } from '@/shared/store/toast';
import { useAnnounce } from '@/shared/store/announce';
import { Icon } from '@/shared/ui/Icon';

export type ActionKind = 'save' | 'action' | 'upload' | 'signin';
export interface RunOptions {
  /** Picks the error copy: save (your edits are kept), action ("click {label} again"), upload, signin. */
  kind?: ActionKind;
  /** The button's visible text, used in "Click {action} again". */
  label?: string;
  /** Busy line, e.g. t('exercises.save_loading'). Default common.saving. */
  busy?: string;
  /** Overrides the offline / server error toast text (e.g. anatomy.publish_error_offline). */
  errorText?: Partial<Record<'offline' | 'server', string>>;
}
export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };
type Phase = 'idle' | 'busy' | 'error';

export function networkErrorText(kind: ActionKind, reason: 'offline' | 'server', label: string): string {
  const off = reason === 'offline';
  switch (kind) {
    case 'save': return t(off ? 'toast.save_error_offline' : 'toast.save_error_server');
    case 'upload': return t(off ? 'toast.upload_error_offline' : 'toast.upload_error_server');
    case 'signin': return t(off ? 'toast.signin_error_offline' : 'toast.signin_error_server');
    default: return t(off ? 'toast.action_error_offline' : 'toast.action_error_server', { action: label });
  }
}

export function useAction(id: string) {
  const toast = useToast();
  const say = useAnnounce();
  const [phase, setPhase] = useState<Phase>('idle');
  const [slow, setSlow] = useState(false);
  const [busyText, setBusyText] = useState('');
  const ctrl = useRef<AbortController | null>(null);
  const slowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastKey = `act:${id}`;
  const msgId = `acterr-${id}`;

  useEffect(() => () => { ctrl.current?.abort(); if (slowTimer.current) clearTimeout(slowTimer.current); }, []);

  const run = useCallback(async <T,>(fn: (signal: AbortSignal) => Promise<T>, o: RunOptions = {}): Promise<ActionResult<T>> => {
    if (ctrl.current && !slow) return { ok: false, error: new ApiError('cancelled') };
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    toast.dismiss(toastKey);
    toast.dismiss('invalid');
    const busy = o.busy ?? t('common.saving');
    setBusyText(busy);
    setPhase('busy');
    setSlow(false);
    say(busy);
    if (slowTimer.current) clearTimeout(slowTimer.current);
    slowTimer.current = setTimeout(() => { if (ctrl.current === c) { setSlow(true); say(t('common.slow_line_action')); } }, SLOW_LINE_AFTER_MS);
    const done = () => { if (slowTimer.current) clearTimeout(slowTimer.current); if (ctrl.current === c) ctrl.current = null; setSlow(false); };
    try {
      const data = await fn(c.signal);
      if (c.signal.aborted) return { ok: false, error: new ApiError('cancelled') };
      done();
      setPhase('idle');
      return { ok: true, data };
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError('server', { details: { cause: String(e) } });
      if (err.kind === 'cancelled' || c.signal.aborted) { if (ctrl.current === c) { done(); setPhase('idle'); } return { ok: false, error: new ApiError('cancelled') }; }
      done();
      if (err.kind === 'offline' || err.kind === 'server') {
        setPhase('error');
        toast.show(o.errorText?.[err.kind] ?? networkErrorText(o.kind ?? 'action', err.kind, o.label ?? t('common.save')), 'error', {
          key: toastKey, msgId, onClose: () => setPhase((p) => (p === 'error' ? 'idle' : p)),
        });
      } else if (err.kind === 'forbidden') {
        setPhase('idle');
        const area = typeof err.details?.area === 'string' ? tk(`nav.${err.details.area}`) : '';
        toast.show(t('access.denied', { area }), 'error', { key: toastKey });
      } else if (err.kind === 'unauthenticated') {
        setPhase('idle');
        // the session ended (account suspended / signed out elsewhere): clear it; the shell sends the user to sign-in
        void getApi().auth.signOut();
      } else setPhase('idle');
      return { ok: false, error: err };
    }
  }, [slow, toast, toastKey, msgId, say]);

  const reset = useCallback(() => { toast.dismiss(toastKey); setPhase('idle'); }, [toast, toastKey]);

  const busy = phase === 'busy';
  /** Spread on the action's button. */
  const buttonProps = useMemo(() => ({
    'aria-busy': busy || undefined,
    'aria-disabled': (busy && !slow) || undefined,
    'aria-describedby': phase === 'error' ? msgId : undefined,
  }), [busy, slow, phase, msgId]);

  /** The busy / slow line under the button (empty when idle). */
  const statusSlot: ReactNode = busy ? (
    <div className="st-slot" data-slot={id}>
      <p className="st-busy"><Icon name="hourglass_top" /><span>{busyText}…</span></p>
      {slow && <p className="st-slow">{t('common.slow_line_action')}</p>}
    </div>
  ) : null;

  return { run, reset, busy, slow, failed: phase === 'error', buttonProps, statusSlot };
}
