import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NotFound from '@/app/not-found';
import { t } from '@/shared/copy';
import { Providers } from '@/shared/layout/Providers';

const back = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ back, push: vi.fn(), replace: vi.fn() }), usePathname: () => '/x' }));

const page = () => render(<Providers><NotFound /></Providers>);

describe('404 page', () => {
  afterEach(() => { vi.restoreAllMocks(); back.mockClear(); });

  it('title, line and a primary Go to Dashboard link; Go back returns to the previous page', async () => {
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(3);
    page();
    expect(screen.getByRole('heading', { level: 1, name: t('not_found.title') })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: t('not_found.title') })).toHaveTextContent(t('not_found.body'));
    const dash = screen.getByRole('link', { name: t('not_found.action') });
    expect(dash).toHaveAttribute('href', '/dashboard');
    expect(dash).toHaveClass('btn-primary');
    await userEvent.click(await screen.findByRole('button', { name: t('not_found.back') }));
    expect(back).toHaveBeenCalledOnce();
  });

  it('no Go back on a link opened fresh (nothing to go back to)', () => {
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(1);
    page();
    expect(screen.queryByRole('button', { name: t('not_found.back') })).toBeNull();
  });
});
