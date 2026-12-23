import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { t } from '@/shared/copy';
import { SubscriptionsScreen } from '@/features/subscriptions/components/SubscriptionsScreen';
import { devSignInAs } from './fake-api/server';
import { db, renderScreen } from './helpers/people';

describe('subscriptions', () => {
  it('store products without prices, what Premium unlocks, sample subscribers, no refund button', async () => {
    devSignInAs('support');
    renderScreen(<SubscriptionsScreen />);
    expect(await screen.findByText(t('subscriptions.plans_title'))).toBeInTheDocument();
    expect(screen.getByText(t('subscriptions.refund_action_absent_note'))).toBeInTheDocument();
    expect(screen.getByText(t('subscriptions.price_note'))).toBeInTheDocument();
    // the stores own the prices: none are shown, and unknown store ids say so
    expect(screen.queryByText(/₹/)).toBeNull();
    expect(screen.getByRole('rowheader', { name: t('subscriptions.billing_monthly') })).toBeInTheDocument();
    expect(screen.getAllByText(t('subscriptions.product_id_not_set')).length).toBeGreaterThan(0);
    const premium = db().programs.filter((p) => p.access === 'premium').length;
    expect(screen.getByText(t('subscriptions.unlocks_programs', { n: premium }))).toBeInTheDocument();
    const subs = screen.getByRole('table', { name: t('subscriptions.subscribers_title') });
    expect(within(subs).getAllByRole('row').length - 1).toBe(Math.min(db().subscribers.length, 25));
    expect(within(subs).getByText('Aarav S.')).toBeInTheDocument();
    expect(document.querySelector('.tag-sample')).not.toBeNull();
    expect(screen.queryByRole('button', { name: /refund/i })).toBeNull();
  });
  it('no subscribers: one line', async () => {
    devSignInAs('admin');
    db().subscribers = [];
    renderScreen(<SubscriptionsScreen />);
    expect(await screen.findByText(t('subscriptions.empty_title'))).toBeInTheDocument();
  });
});
