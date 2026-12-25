import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { t } from '@/shared/copy';
import { initials } from '@/shared/lib/format';
import { TopBar } from '@/shared/layout/TopBar';
import { renderScreen } from './helpers/people';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), usePathname: () => '/dashboard' }));

const me = { userId: 'u_1', role: 'admin' as const, name: 'Meera K.', email: 'meera.k@example.com' };

describe('top bar (user 2026-12-24 "improve this")', () => {
  it('initials from up to two words', () => {
    expect(initials('Meera K.')).toBe('MK');
    expect(initials('deepak')).toBe('D');
    expect(initials('  ')).toBe('?');
  });
  it('account block: initials, name and role, read out as one "Signed in as" line; a Sign out button; sidebar toggle labelled from copy', () => {
    renderScreen(<TopBar me={me} onMenu={() => undefined} menuOpen={false} navHidden={false} onToggleNav={() => undefined} />);
    expect(document.querySelector('.acct .avatar')?.textContent).toBe('MK');
    expect(screen.getByText(`${t('top_bar.signed_in_as', { name: 'Meera K.' })}, ${t('top_bar.role_label', { role: t('top_bar.role_admin') })}`)).toHaveClass('sr-only');
    expect(screen.getByRole('button', { name: t('top_bar.sign_out') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('shell.nav_collapse') })).toHaveAttribute('aria-expanded', 'true');
  });
});
