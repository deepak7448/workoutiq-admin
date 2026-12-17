'use client';
/* The signed-in app: skip link, side nav (or drawer), top bar, offline banner, content, Review tools.
   Route guard (mirrors the server's RBAC; the API re-checks every call):
   - no session -> /sign-in?next=<this path + query> (also when a call ends the session: lib/api/sessionEnd)
   - on load the stored session is re-checked with the server (auth.verify): a suspended account or a role that
     doesn't match the staff list ends the session, so the UI never runs on a role from storage
   - the role can't VIEW this area -> AccessDenied in place (the URL stays, the nav doesn't list the area)
   On every route change focus moves to the page title (h1), so screen readers hear the new page. */
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { t } from '@/shared/copy';
import { useHydrated } from '@/shared/hooks/useHydrated';
import { getApi, IS_DEMO } from '@/shared/lib/api';
import { focusPageTitle, takeTitleFocusRequest } from '@/shared/lib/focus';
import { areaForPath, can } from '@/shared/lib/rbac';
import { Drawer } from '@/shared/ui/Drawer';
import { LogoMark } from '@/shared/ui/LogoMark';
import { useSession } from '@/features/auth/lib/session';
import { AccessDenied } from '@/features/auth/components/AccessDenied';
import { OfflineBanner } from './OfflineBanner';
import { SideNav } from './SideNav';
import { TopBar } from './TopBar';

/* Review tools carry the demo server's controls and data: their own chunk, loaded after the shell, demo build only. */
const DevToolbar = dynamic(() => import('./DevToolbar').then((m) => m.DevToolbar), { ssr: false });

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

  useEffect(() => {
    if (hydrated && !me) router.replace(`/sign-in?next=${encodeURIComponent(path + window.location.search)}`);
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
      <div className="shell-load-box">
        <LogoMark />
        <span className="load-head"><i className="spin" aria-hidden="true" /><span>{t('common.loading')}…</span></span>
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
      {IS_DEMO && <DevToolbar />}
    </>
  );
}
