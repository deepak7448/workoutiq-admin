import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { t } from '@/shared/copy';
import { SubscriptionsScreen } from '@/features/subscriptions/components/SubscriptionsScreen';
import { devSignInAs } from '@/shared/lib/api/mock/server';
import { db, renderScreen } from './helpers/people';

describe('subscriptions', () => {
  it('labelled mock: plans with example prices, what Premium unlocks, sample subscribers, no refund button', async () => {
    devSignInAs('support');
    renderScreen(<SubscriptionsScreen />);
    expect(await screen.findByText(t('subscriptions.plans_title'))).toBeInTheDocument();
    expect(screen.getByText(t('common.prototype_mock_tag'))).toBeInTheDocument();
    expect(screen.getByText(new RegExp(t('subscriptions.refund_action_absent_note')))).toBeInTheDocument();
    expect(screen.getByText(t('subscriptions.price_monthly', { amount: 299 }))).toBeInTheDocument();
    expect(screen.getByText(t('subscriptions.price_yearly', { amount: 2499 }))).toBeInTheDocument();
    expect(screen.getAllByText(t('common.example_price_tag'))).toHaveLength(2);
    const premium = db().programs.filter((p) => p.access === 'premium').length;
    expect(screen.getByText(t('subscriptions.unlocks_programs', { n: premium }))).toBeInTheDocument();
    const subs = screen.getByRole('table', { name: t('subscriptions.subscribers_title') });
    expect(within(subs).getAllByRole('row').length - 1).toBe(db().subscribers.length);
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
