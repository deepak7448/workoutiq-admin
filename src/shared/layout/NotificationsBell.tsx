'use client';
/* The bell in the top bar (API.md §19 "Top bar"): the server's unread count on it (read out in its name), and a panel
   with the last 30 days: new user reports (open the report) and the staff member's own video checks (open the
   exercise's media). Opening the panel marks everything seen on the server; the items keep their unread mark until
   the panel is next opened. Escape or a click outside closes it (focus back on the bell). Re-read after any change. */
import { useEffect, useRef, useState } from 'react';
import { hasCopy, t, tk, tn } from '@/shared/copy';
import { getApi } from '@/shared/lib/api';
import { useQuery } from '@/shared/lib/api/query';
import { refusedKey } from '@/shared/lib/api/refusals';
import type { AdminNotification, NotificationsPage } from '@/shared/lib/api/types';
import { fmtWhen } from '@/shared/lib/format';
import { AppLink } from '@/shared/store/navGuard';
import { IconButton } from '@/shared/ui/Button';
import { Icon } from '@/shared/ui/Icon';

/** One panel's worth; older ones stay on their pages (reports, media). */
const SHOWN = 20;
const BADGE_MAX = 9;

function line(n: AdminNotification): { text: string; detail?: string; href: string } {
  if (n.kind === 'report_new') {
    const type = n.detail && hasCopy(`reports.type_${n.detail}`) ? tk(`reports.type_${n.detail}`) : '';
    return { text: t('top_bar.notif_report_new', { type }), href: `/reports/${n.target_id}` };
  }
  const name = n.name ?? n.target_id;
  if (n.kind === 'video_ready') return { text: t('top_bar.notif_video_ready', { name }), href: `/media/${n.target_id}` };
  return { text: t('top_bar.notif_video_rejected', { name }), detail: t(refusedKey('video', n.detail)), href: `/media/${n.target_id}` };
}

export function NotificationsBell() {
  const q = useQuery('notifications', (api, signal) => api.notifications.list({ limit: SHOWN, signal }));
  const [open, setOpen] = useState(false);
  // the page that was on screen when everything was marked seen: its count no longer shows
  const [seenPage, setSeenPage] = useState<NotificationsPage>();
  const wrap = useRef<HTMLDivElement>(null);
  const unread = q.data && q.data !== seenPage ? q.data.unread : 0;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const toggle = () => {
    if (open) { setOpen(false); return; }
    setOpen(true);
    const page = q.data;
    if (page?.unread) getApi().notifications.seen().then(() => setSeenPage(page), () => undefined);
  };
  const label = unread ? tn('top_bar.notifications_unread', unread) : t('top_bar.notifications');
  const items = q.data?.items ?? [];

  return (
    <div className="notif" ref={wrap} onKeyDown={(e) => {
      if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); wrap.current?.querySelector<HTMLButtonElement>('.notif-btn')?.focus(); }
    }}>
      <IconButton className="notif-btn" icon="notifications" label={label} title={label} aria-expanded={open} aria-controls={open ? 'notif-panel' : undefined} onClick={toggle} />
      {unread > 0 && <span className="notif-count" aria-hidden="true">{unread > BADGE_MAX ? `${BADGE_MAX}+` : unread}</span>}
      {open && (
        <section id="notif-panel" className="notif-panel" aria-labelledby="notif-title">
          <h2 id="notif-title" className="notif-title">{t('top_bar.notifications')}</h2>
          {q.status === 'error' && <p className="help">{t('top_bar.notif_error')}</p>}
          {q.status === 'ok' && !items.length && <p className="notif-empty"><Icon name="inbox" /><span>{t('top_bar.notif_empty')}</span></p>}
          {items.length > 0 && (
            <ul className="notif-list">
              {items.map((n) => {
                const l = line(n);
                return (
                  <li key={n.id}>
                    <AppLink href={l.href} className="notif-item" data-unread={n.unread || undefined} onClick={() => setOpen(false)}>
                      <span className="notif-text">
                        {n.unread && <span className="sr-only">{t('top_bar.notif_unread_sr')} </span>}
                        <b>{l.text}</b>
                        {l.detail && <span className="muted">{l.detail}</span>}
                        <time className="cap" dateTime={n.at}>{fmtWhen(n.at)}</time>
                      </span>
                    </AppLink>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
