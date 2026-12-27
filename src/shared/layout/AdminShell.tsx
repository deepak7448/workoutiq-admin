'use client';
/* The signed-in app: skip link, side nav (or drawer), top bar, offline banner, content.
   Route guard (mirrors the server's RBAC; the API re-checks every call):
   - no session -> /sign-in?next=<this path + query> (also when a call ends the session: lib/api/sessionEnd); a page
     opened without one (new tab, bookmark) first restores it from the NextAuth cookie (auth.restore)
   - on load the stored session is re-checked with the server (auth.verify): a suspended account or a changed role
     ends the session, so the UI never runs on a role from storage
   - the role can't VIEW this area -> AccessDenied in place (the URL stays, the nav doesn't list the area)
   On every route change focus moves to the page title (h1), so screen readers hear the new page. */
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { t } from '@/shared/copy';
import { useHydrated } from '@/shared/hooks/useHydrated';
import { getApi } from '@/shared/lib/api';
import { focusPageTitle, takeTitleFocusRequest } from '@/shared/lib/focus';
import { areaForPath, can } from '@/shared/lib/rbac';
import { Drawer } from '@/shared/ui/Drawer';
import { LogoMark } from '@/shared/ui/LogoMark';
import { useSession } from '@/features/auth/lib/session';
import { AccessDenied } from '@/features/auth/components/AccessDenied';
import { Wordmark } from './Brand';
import { OfflineBanner } from './OfflineBanner';
import { SideNav } from './SideNav';
import { TopBar } from './TopBar';

export function AdminShell({ children }: { children: ReactNode }) {
  const hydrated = useHydrated();
  const me = useSession();
  const path = usePathname();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [navHidden, setNavHidden] = useState(false);
  const first = useRef(true);
  const titleEl = useRef<Element | null>(null);
  const area = areaForPath(path);

  // The stored session is per tab, the sign-in cookie is not: a page that opens without a stored session (a new tab,
  // a bookmark) first fills it from the cookie, once (the ref keeps the one check across React's dev re-runs). A page
  // that opened signed in skips that, so a session ended later (a 401, sign-out) goes straight to sign-in.
  const restored = useRef<Promise<void> | null>(null);
  useEffect(() => {
    if (!hydrated) return;
    restored.current ??= me ? Promise.resolve() : getApi().auth.restore().catch(() => undefined);
    if (me) return;
    let live = true;
    void restored.current.then(() => {
      if (live && !getApi().auth.session()) router.replace(`/sign-in?next=${encodeURIComponent(path + window.location.search)}`);
    });
    return () => { live = false; };
  }, [hydrated, me, path, router]);

  // once per signed-in user: the server's view of the session (failures other than unauthenticated change nothing)
  const userId = me?.userId;
  useEffect(() => {
    if (!hydrated || !userId) return;
    const ctrl = new AbortController();
    getApi().auth.verify?.({ signal: ctrl.signal }).catch(() => undefined);
    return () => ctrl.abort();
  }, [hydrated, userId]);

  // The new page's h1 can arrive a few frames after the path changes (loading.tsx shows first): wait for a title
  // element that isn't the old one, then focus it.
  // (Same page component with a new id can keep its h1 element: then focus after ~0.5 s.)
  useEffect(() => {
    let frames = 0;
    if (first.current) {
      first.current = false;
      // a plain page load keeps the browser's focus; arriving from sign-in focuses the new page's title
      if (!takeTitleFocusRequest()) { titleEl.current = document.querySelector('[data-page-title]'); return; }
      frames = -90;
    }
    let h = 0;
    const tick = () => {
      const now = document.querySelector('[data-page-title]');
      if ((now && now !== titleEl.current) || frames++ > 30) { titleEl.current = now; focusPageTitle(); return; }
      h = requestAnimationFrame(tick);
    };
    h = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(h);
  }, [path]);

  if (!hydrated || !me) return (
    <div className="signed-out shell-load" role="status" aria-busy="true">
      {/* the brand loading screen (user mockup 2026-12-25): the mark with its blue dot, the wordmark, a spinner and one line */}
      <div className="shell-load-box">
        <LogoMark spark />
        <Wordmark />
        <i className="spin" aria-hidden="true" />
        <b className="shell-load-title">{t('common.loading')}…</b>
        <span className="shell-load-lead">{t('shell.loading_lead')}</span>
      </div>
    </div>
  );

  const allowed = area === null || can(me.role, area, 'view');
  return (
    <>
      <a className="skip" href="#main">{t('shell.skip_link')}</a>
      <div className="app" data-app-root data-nav-hidden={navHidden || undefined}>
        <SideNav role={me.role} />
        <TopBar me={me} menuOpen={menu} onMenu={() => setMenu(true)} navHidden={navHidden} onToggleNav={() => setNavHidden((v) => !v)} />
        <main className="acontent" id="main" tabIndex={-1}>
          <OfflineBanner />
          {allowed ? children : <AccessDenied area={area} />}
        </main>
      </div>
      <Drawer open={menu} label={t('nav.label')} onClose={() => setMenu(false)}>
        <SideNav role={me.role} onNavigate={() => setMenu(false)} />
      </Drawer>
    </>
  );
}
