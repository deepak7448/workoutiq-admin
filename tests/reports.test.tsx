import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { t } from '@/shared/copy';
import { ReportDetailScreen } from '@/features/reports/components/ReportDetailScreen';
import { ReportsScreen } from '@/features/reports/components/ReportsScreen';
import { NEXT, statusLabel, typeLabel } from '@/features/reports/lib/reports';
import { devSignInAs } from './fake-api/server';
import { rangeText } from './helpers/pages';
import { db, expectToast, renderScreen } from './helpers/people';
import { choose } from './helpers/choose';

describe('reports list', () => {
  it('newest first; type opens the report; About shows the item name, not its id', async () => {
    devSignInAs('support');
    renderScreen(<ReportsScreen />);
    const table = await screen.findByRole('table', { name: t('reports.title') });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('5 Dec 2026');
    expect(within(rows[0]).getByRole('link', { name: t('reports.type_content_error') })).toHaveAttribute('href', '/reports/r_001');
    expect(rows[0]).toHaveTextContent('Lat pulldown');
    expect(rows[0]).toHaveTextContent(t('reports.unassigned'));
  });
  it('filters narrow the list; Clear filters resets', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ReportsScreen />);
    await screen.findByRole('table', { name: t('reports.title') });
    await choose(user, screen.getByRole('combobox', { name: t('reports.filter_type') }), typeLabel('bug'));
    expect(await screen.findByText(rangeText(3))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t('common.clear_filters') }));
    expect(await screen.findByText(rangeText(10))).toBeInTheDocument();
  });
  it('"Open" with no open reports says so and offers Show all', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    for (const r of db().reports) if (r.status === 'open') r.status = 'resolved';
    renderScreen(<ReportsScreen />);
    await screen.findByRole('table', { name: t('reports.title') });
    await choose(user, screen.getByRole('combobox', { name: t('reports.filter_status') }), statusLabel('open'));
    expect(await screen.findByText(t('reports.empty_open'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t('reports.empty_open_action') }));
    expect(await screen.findByRole('table', { name: t('reports.title') })).toBeInTheDocument();
  });
});

describe('report detail', () => {
  it('facts, a link to the reported item, and the status flow: start review -> resolve (needs a note) -> reopen', async () => {
    const user = userEvent.setup();
    devSignInAs('support');
    renderScreen(<ReportDetailScreen id="r_001" />);
    expect(await screen.findByRole('heading', { level: 1, name: `${t('reports.detail_title')}: ${t('reports.type_content_error')}` })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t('reports.open_item', { name: 'Lat pulldown' }) })).toHaveAttribute('href', '/exercises/lat_pulldown');
    expect(screen.getByText('Kiara D.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: t(NEXT.open.label) }));
    await expectToast(t('reports.toast_review_started'));
    expect(db().reports.find((r) => r.id === 'r_001')?.assigned_to).toBe('u_024');
    await waitFor(() => expect(screen.getByRole('button', { name: t(NEXT.in_review.label) })).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: t(NEXT.in_review.label) }));
    const note = screen.getByLabelText(t('reports.note_label'));
    expect(screen.getByText(t('reports.resolve_note_required'))).toBeInTheDocument();
    expect(note).toHaveAttribute('aria-invalid', 'true');
    expect(note).toHaveFocus();
    expect(db().reports.find((r) => r.id === 'r_001')?.status).toBe('in_review');

    await user.type(note, 'Added a grip-width cue.');
    await user.click(screen.getByRole('button', { name: t(NEXT.in_review.label) }));
    await expectToast(t('reports.toast_resolved'));
    expect(db().reports.find((r) => r.id === 'r_001')).toMatchObject({ status: 'resolved', note: 'Added a grip-width cue.' });
    expect(db().audit.at(-1)?.action).toBe('report.resolve');
    expect(await screen.findByRole('button', { name: t(NEXT.resolved.label) })).toBeInTheDocument();
  });
  it('save note on its own', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ReportDetailScreen id="r_003" />);
    const note = await screen.findByLabelText(t('reports.note_label'));
    await user.type(note, 'Asked for a screen recording.');
    await user.click(screen.getByRole('button', { name: t('common.save') }));
    await expectToast(t('reports.toast_note_saved'));
    expect(db().reports.find((r) => r.id === 'r_003')?.note).toBe('Asked for a screen recording.');
  });
  it('a bug report has no item; unknown id shows not found', async () => {
    devSignInAs('admin');
    const { unmount } = renderScreen(<ReportDetailScreen id="r_003" />);
    expect(await screen.findByText(t('reports.detail_platform'))).toBeInTheDocument();
    unmount();
    renderScreen(<ReportDetailScreen id="r_999" />);
    expect(await screen.findByText(t('reports.not_found'))).toBeInTheDocument();
  });
});
