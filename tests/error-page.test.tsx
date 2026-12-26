import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import SegmentError from '@/app/(admin)/error';
import { t } from '@/shared/copy';
import { Providers } from '@/shared/layout/Providers';

describe('render-error page', () => {
  it('centred title and line, Try again re-renders, a link to the Dashboard; the error itself is never shown', async () => {
    const reset = vi.fn();
    render(<Providers><SegmentError error={new Error('secret detail')} reset={reset} /></Providers>);
    expect(screen.getByRole('heading', { level: 1, name: t('error_page.title') })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: t('error_page.title') })).toHaveTextContent(t('error_page.body'));
    expect(screen.queryByText(/secret detail/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: t('error_page.retry') }));
    expect(reset).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: t('access.go_dashboard') })).toHaveAttribute('href', '/dashboard');
  });
});
