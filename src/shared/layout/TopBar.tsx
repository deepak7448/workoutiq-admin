'use client';
import { useRouter } from 'next/navigation';
import { t, tk } from '@/shared/copy';
import { requestTitleFocus } from '@/shared/lib/focus';
import { useConfirmLeave } from '@/shared/store/navGuard';
import { useToast } from '@/shared/store/toast';
import type { Session } from '@/shared/types/admin';
import { Button, IconButton } from '@/shared/ui/Button';
import { Tag } from '@/shared/ui/Tag';
import { Icon } from '@/shared/ui/Icon';
import { useSignOut } from '@/features/auth/lib/session';

/** Signed in as {name} · Role · Sign out (asks first when a form has unsaved changes). Menu opens the nav drawer on
    narrow screens. Under 480 px (320 px reflow, WCAG 1.4.10) "Signed in as" and the Sign out word are visually hidden
    (still read out): the role tag and the Sign out icon stay. */
export function TopBar({ me, onMenu, menuOpen, navHidden, onToggleNav }: {
  me: Session; onMenu: () => void; menuOpen: boolean; navHidden?: boolean; onToggleNav?: () => void;
}) {
  const signOut = useSignOut();
  const confirmLeave = useConfirmLeave();
  const toast = useToast();
  const router = useRouter();
  // "Signed in as {name}": the words muted, the name bold (prototype), wherever the copy puts {name}
  const [pre, post = ''] = t('top_bar.signed_in_as', { name: '\u0000' }).split('\u0000');
  return (
    <header className="atop">
      <IconButton className="menu-btn" icon="menu" size="lg" label={t(menuOpen ? 'shell.menu_close' : 'shell.menu_open')} aria-expanded={menuOpen} onClick={onMenu} />
      {onToggleNav && (
        <IconButton
          className="nav-toggle"
          icon={navHidden ? 'panel_left_open' : 'panel_left_close'}
          size="md"
          label={navHidden ? 'Expand sidebar' : 'Collapse sidebar'}
          title={navHidden ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!navHidden}
          onClick={onToggleNav}
        />
      )}
      <span className="sp" />
      <p className="who"><Icon name="badge" /><span className="who-txt">{pre}<b>{me.name}</b>{post}</span></p>
      <Tag>{t('top_bar.role_label', { role: tk(`top_bar.role_${me.role}`) })}</Tag>
      <Button variant="ghost" size="sm" icon="logout" className="signout" onClick={() => confirmLeave(async () => {
        await signOut();
        toast.clear();
        toast.show(t('top_bar.signed_out_toast'), 'info');
        requestTitleFocus();
        router.replace('/sign-in');
      })}><span className="signout-lbl">{t('top_bar.sign_out')}</span></Button>
    </header>
  );
}
