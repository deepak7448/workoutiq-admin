'use client';
/* Loading, empty and error states (PLAN.md v0.8 pattern, as in the admin frames).
   LoadState wraps a screen's content: skeleton while loading (+ "Still loading" and Retry after 10 s), the error
   state (offline or server copy, Retry) on failure, the children when loaded. Copy per area: `${area}.loading`,
   `${area}.error_offline|server`, falling back to common.*.
   A record that doesn't exist (not_found) is not an error to retry: NotFoundState says so and links back to the
   list (`back`). An ended session (unauthenticated) shows nothing to act on: the shell is already sending the user
   to Sign in (see lib/api/sessionEnd).
   A failed load looks like the admin's error page (user 2026-12-26): badge, title, the area's line, Retry and the
   Dashboard. `inline` keeps the small box, for a part of a page (one card) whose neighbours did load. */
import { usePathname } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { hasCopy, t, tk } from '@/shared/copy';
import type { QueryResult } from '@/shared/lib/api/query';
import { useAnnounce } from '@/shared/store/announce';
import { Button } from './Button';
import { Icon, IconTile, type IconName, type Tone } from './Icon';
import { LinkButton } from './LinkButton';

export type SkeletonShape = 'list' | 'tiles' | 'cards' | 'form';

/** `n` grey bars of one kind (keys are positions: the bars never reorder). */
const bars = (n: number, kind: string) => Array.from({ length: n }, (_, i) => <i key={i} className={`sk ${kind}`} />);

/** A card's outline while it loads: the head (title + lead) on its divider, then `children` (lines by default). */
export function SkeletonCard({ children = bars(4, 'sk-line') }: { children?: ReactNode }) {
  return (
    <div className="card sk-card">
      <div className="card-head"><div><i className="sk sk-title" /><i className="sk sk-lead" /></div></div>
      {children}
    </div>
  );
}

/** One skeleton per content shape, laid out like the real content: KPI tiles + chart cards (dashboard), a table
    (lists), cards (detail screens) or a form card. Bars shimmer; under reduced motion they are static. */
export function Skeleton({ shape = 'list' }: { shape?: SkeletonShape }) {
  if (shape === 'tiles') return (
    <>
      <div className="tiles">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="card sk-tile"><i className="sk sk-ico" /><div>{bars(1, 'sk-num')}{bars(1, 'sk-lead')}</div></div>)}
      </div>
      <div className="cols sec"><SkeletonCard>{bars(1, 'sk-chart')}</SkeletonCard><SkeletonCard>{bars(1, 'sk-chart')}</SkeletonCard></div>
    </>
  );
  if (shape === 'cards') return <><SkeletonCard /><SkeletonCard /></>;
  if (shape === 'form') return <SkeletonCard><div className="form-grid">{Array.from({ length: 6 }, (_, i) => <div key={i} className="fld">{bars(1, 'sk-label')}{bars(1, 'sk-field')}</div>)}</div></SkeletonCard>;
  return (
    <div className="tbl-wrap sk-table">
      {Array.from({ length: 9 }, (_, i) => <div key={i} className="sk-tr">{bars(4, 'sk-cell')}</div>)}
    </div>
  );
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

export function LoadState<T>({ q, area, shape = 'list', back, inline = false, children }: { q: QueryResult<T>; area: string; shape?: SkeletonShape; back?: string; inline?: boolean; children: (data: T) => ReactNode }) {
  const say = useAnnounce();
  const onDashboard = usePathname() === '/dashboard';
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
    const icon = reason === 'offline' ? 'cloud_off' : 'error';
    if (inline) return (
      <section className="st-err" data-reason={reason} tabIndex={-1} ref={errRef} aria-labelledby={`sterr-${area}`}>
        <p id={`sterr-${area}`}><Icon name={icon} /><span>{loadErrorText(area, reason)}</span></p>
        <Button icon="refresh" onClick={q.retry}>{t('common.retry')}</Button>
      </section>
    );
    return (
      <section className="st-err err-page" data-reason={reason} tabIndex={-1} ref={errRef} aria-labelledby={`sterr-${area}`}>
        <span className="err-badge" aria-hidden="true"><Icon name={icon} /></span>
        <h2 id={`sterr-${area}`} className="title">{t(reason === 'offline' ? 'common.load_error_title_offline' : 'error_page.title')}</h2>
        <p>{loadErrorText(area, reason)}</p>
        <div className="row-x">
          <Button variant="primary" icon="refresh" onClick={q.retry}>{t('common.retry')}</Button>
          {!onDashboard && <LinkButton href="/dashboard" icon="space_dashboard">{t('access.go_dashboard')}</LinkButton>}
        </div>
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

/** The one empty state for lists: an icon, an optional bold title, one line saying what goes here, at most one real
    action. */
export function EmptyState({ title, text, action, icon = 'inbox', tone = 'neutral' }: { title?: string; text: string; action?: ReactNode; icon?: IconName; tone?: Tone }) {
  return <div className="empty"><IconTile name={icon} tone={tone} />{title && <b className="empty-title">{title}</b>}<p>{text}</p>{action}</div>;
}

/** The empty state of a filtered list: the search icon, one line, and the one way out (clear the filters). */
export function NoMatchState({ text, clearLabel, onClear }: { text: string; clearLabel: string; onClear: () => void }) {
  return <EmptyState icon="search" text={text} action={<Button onClick={onClear}>{clearLabel}</Button>} />;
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
