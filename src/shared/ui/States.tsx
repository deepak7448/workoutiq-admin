'use client';
/* Loading, empty and error states (PLAN.md v0.8 pattern, as in the admin frames).
   LoadState wraps a screen's content: skeleton while loading (+ "Still loading" and Retry after 10 s), the error
   state (offline or server copy, Retry) on failure, the children when loaded. Copy per area: `${area}.loading`,
   `${area}.error_offline|server`, falling back to common.*.
   A record that doesn't exist (not_found) is not an error to retry: NotFoundState says so and links back to the
   list (`back`). An ended session (unauthenticated) shows nothing to act on: the shell is already sending the user
   to Sign in (see lib/api/sessionEnd). */
import { useEffect, useRef, type ReactNode } from 'react';
import { hasCopy, t, tk } from '@/shared/copy';
import type { QueryResult } from '@/shared/lib/api/query';
import { useAnnounce } from '@/shared/store/announce';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { LinkButton } from './LinkButton';

export type SkeletonShape = 'list' | 'tiles' | 'cards' | 'form';

export function Skeleton({ shape = 'list' }: { shape?: SkeletonShape }) {
  if (shape === 'tiles') return <><div className="sk-tiles"><i className="sk" /><i className="sk" /><i className="sk" /><i className="sk" /></div><i className="sk sk-block" /></>;
  if (shape === 'cards') return <><i className="sk sk-block" /><i className="sk sk-block" /></>;
  if (shape === 'form') return <>{Array.from({ length: 6 }, (_, i) => <i key={i} className="sk sk-row" />)}</>;
  return <><i className="sk sk-head" />{Array.from({ length: 8 }, (_, i) => <i key={i} className="sk sk-row" />)}</>;
}

export const loadingText = (area: string) => (hasCopy(`${area}.loading`) ? tk(`${area}.loading`) : t('common.loading'));
export const loadErrorText = (area: string, reason: 'offline' | 'server') =>
  hasCopy(`${area}.error_${reason}`) ? tk(`${area}.error_${reason}`) : t(reason === 'offline' ? 'common.load_error_offline' : 'common.load_error_server');

/** "This X doesn't exist" + Back to the list (or the dashboard). Copy: `${area}.not_found|back_to_list`, else common. */
export function NotFoundState({ area, back }: { area: string; back?: string }) {
  const text = hasCopy(`${area}.not_found`) ? tk(`${area}.not_found`) : t('common.not_found');
  const label = back ? (hasCopy(`${area}.back_to_list`) ? tk(`${area}.back_to_list`) : t('common.back_to_list')) : t('not_found.action');
  return <EmptyState icon="info" text={text} action={<LinkButton href={back ?? '/dashboard'} icon="arrow_back">{label}</LinkButton>} />;
}

export function LoadState<T>({ q, area, shape = 'list', back, children }: { q: QueryResult<T>; area: string; shape?: SkeletonShape; back?: string; children: (data: T) => ReactNode }) {
  const say = useAnnounce();
  const errRef = useRef<HTMLElement>(null);
  const kind = q.error?.kind;
  const reason = kind === 'offline' ? 'offline' : 'server';
  useEffect(() => {
    if (q.status === 'loading') { const h = setTimeout(() => say(loadingText(area)), 300); return () => clearTimeout(h); }
    if (q.status === 'error' && kind !== 'not_found' && kind !== 'unauthenticated') say(loadErrorText(area, reason));
  }, [q.status, area, reason, kind, say]);

  if (q.status === 'ok' && q.data !== undefined) return <>{children(q.data)}</>;
  if (q.status === 'error') {
    if (kind === 'not_found') return <NotFoundState area={area} back={back} />;
    if (kind === 'unauthenticated') return <p className="muted" role="status">{t('sign_in.session_ended')}</p>;
    return (
      <section className="st-err" data-reason={reason} tabIndex={-1} ref={errRef} aria-labelledby={`sterr-${area}`}>
        <p id={`sterr-${area}`}><Icon name={reason === 'offline' ? 'cloud_off' : 'error'} /><span>{loadErrorText(area, reason)}</span></p>
        <Button icon="refresh" onClick={q.retry}>{t('common.retry')}</Button>
      </section>
    );
  }
  return (
    <div className="st-load" role="status" aria-busy="true" tabIndex={-1}>
      <p className="load-head"><i className="spin" aria-hidden="true" /><span>{loadingText(area)}…</span></p>
      <div className="st-load" aria-hidden="true"><Skeleton shape={shape} /></div>
      {q.slow && <><p className="st-slow">{t('common.slow_line')}</p><div><Button icon="refresh" onClick={q.retry}>{t('common.retry')}</Button></div></>}
    </div>
  );
}

/** One line saying what goes here + at most one action. */
export function EmptyState({ text, action, icon }: { text: string; action?: ReactNode; icon?: IconName }) {
  return <div className="empty">{icon && <Icon name={icon} />}<p>{text}</p>{action}</div>;
}

export function NoteBox({ icon = 'info', children }: { icon?: IconName; children: ReactNode }) {
  return <div className="note-box"><Icon name={icon} /><span>{children}</span></div>;
}

/** A refusal explained in place (sign-in): danger-tinted box, icon + bold title + text. tabIndex -1 so the form can
    move focus to it; on focus a screen reader reads the title (name) and the text (description). */
export function AlertBox({ id, icon, title, children }: { id: string; icon: IconName; title: string; children: ReactNode }) {
  return (
    <div className="alert-box" id={id} tabIndex={-1} role="group" aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`}>
      <Icon name={icon} size="lg" />
      <div>
        <b id={`${id}-t`}>{title}</b>
        <p id={`${id}-d`}>{children}</p>
      </div>
    </div>
  );
}

/** A labelled placeholder plate: never an invented image or video. */
export function PlaceholderPlate({ icon = 'image', title, children }: { icon?: IconName; title: string; children?: ReactNode }) {
  return <div className="plate"><Icon name={icon} size="lg" /><b>{title}</b>{children}</div>;
}

/** Error summary above a form after a failed submit: links to each field (ids from the field components). */
export function ErrorSummary({ errors, id = 'errsum' }: { errors: { field: string; target: string; text: string }[]; id?: string }) {
  if (!errors.length) return null;
  const n = errors.length;
  return (
    <section className="summary" tabIndex={-1} id={id} aria-labelledby={`${id}-t`}>
      <h2 id={`${id}-t`}><Icon name="error" />{t('common.error_summary_title')}</h2>
      <p className="cap">{n === 1 ? t('common.error_summary_count_one') : t('common.error_summary_count', { n })}</p>
      <ul>
        {errors.map((e) => (
          <li key={e.field}>
            <a className="lnk" href={`#${e.target}`} onClick={(ev) => { ev.preventDefault(); document.getElementById(e.target)?.focus(); }}>{e.text}</a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ProgressBar({ label, value, text }: { label: string; value: number; text: string }) {
  return (
    <div className="prog">
      <span className="pct" aria-hidden="true">{text}</span>
      <progress max={100} value={value} aria-label={label} aria-valuetext={text} />
    </div>
  );
}
