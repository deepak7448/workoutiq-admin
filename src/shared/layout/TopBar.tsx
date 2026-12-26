'use client';
import { useRouter } from 'next/navigation';
import { t, tk } from '@/shared/copy';
import { requestTitleFocus } from '@/shared/lib/focus';
import { useConfirmLeave } from '@/shared/store/navGuard';
import { useToast } from '@/shared/store/toast';
import type { Session } from '@/shared/types/admin';
import { Avatar } from '@/shared/ui/Avatar';
import { Button, IconButton } from '@/shared/ui/Button';
import { useSignOut } from '@/features/auth/lib/session';
import { Breadcrumbs } from './Breadcrumbs';
import { GlobalSearch } from './GlobalSearch';
import { NotificationsBell } from './NotificationsBell';
import { ThemeMenu } from './ThemeMenu';
import { useTrail } from './PageTrail';

/** Left: the current page (its name, or the breadcrumb trail on a detail page; the h1 below names it for screen
    readers, so a lone page name is hidden from them). Middle: Search (⌘K / Ctrl+K). Right: the theme switch · the notifications bell · account block (initials, name, role; "Signed in as" is
    read out) · divider · Sign out (asks first when a form has unsaved changes). Menu opens the nav drawer on narrow screens. Under 480 px (320 px reflow, WCAG 1.4.10) the name
    and the Sign out word are visually hidden (still read out): the initials and the Sign out icon stay. */
export function TopBar({ me, onMenu, menuOpen, navHidden, onToggleNav }: {
  me: Session; onMenu: () => void; menuOpen: boolean; navHidden?: boolean; onToggleNav?: () => void;
}) {
  const signOut = useSignOut();
  const confirmLeave = useConfirmLeave();
  const toast = useToast();
  const router = useRouter();
  const role = tk(`top_bar.role_${me.role}`);
  const trail = useTrail();
  return (
    <header className="atop">
      <IconButton className="menu-btn" icon="menu" size="lg" label={t(menuOpen ? 'shell.menu_close' : 'shell.menu_open')} aria-expanded={menuOpen} onClick={onMenu} />
      {onToggleNav && (
        <IconButton
          className="nav-toggle"
          icon={navHidden ? 'panel_left_open' : 'panel_left_close'}
          size="md"
          label={t(navHidden ? 'shell.nav_expand' : 'shell.nav_collapse')}
          title={t(navHidden ? 'shell.nav_expand' : 'shell.nav_collapse')}
          aria-expanded={!navHidden}
          onClick={onToggleNav}
        />
      )}
      {trail.length > 1
        ? <Breadcrumbs items={trail} label={t('shell.breadcrumb_label')} />
        : <p className="atop-page" aria-hidden="true">{trail[0]?.label}</p>}
      <span className="sp" />
      <GlobalSearch />
      <span className="sp" />
      <ThemeMenu />
      <NotificationsBell />
      <div className="acct">
        <Avatar name={me.name} />
        <p className="acct-txt">
          <span className="sr-only">{t('top_bar.signed_in_as', { name: me.name })}, {t('top_bar.role_label', { role })}</span>
          <b aria-hidden="true">{me.name}</b>
          <span className="acct-role" aria-hidden="true">{role}</span>
        </p>
      </div>
      <span className="atop-div" aria-hidden="true" />
      <Button variant="secondary" size="sm" icon="logout" className="signout" onClick={() => confirmLeave(async () => {
        await signOut();
        toast.clear();
        toast.show(t('top_bar.signed_out_toast'), 'info');
        requestTitleFocus();
        router.replace('/sign-in');
      })}><span className="signout-lbl">{t('top_bar.sign_out')}</span></Button>
    </header>
  );
}
