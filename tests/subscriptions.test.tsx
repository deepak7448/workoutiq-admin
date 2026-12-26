import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { t, tn } from '@/shared/copy';
import { __setApiForTests } from '@/shared/lib/api';
import { SubscriptionsScreen } from '@/features/subscriptions/components/SubscriptionsScreen';
import { createFakeApi, devSignInAs } from './fake-api/server';
import { db, renderScreen } from './helpers/people';

const plansTable = () => screen.getByRole('table', { name: t('subscriptions.plans_title') });

describe('subscriptions', () => {
  it('store products without prices, what Premium unlocks, sample subscribers, no refund button', async () => {
    devSignInAs('support');
    renderScreen(<SubscriptionsScreen />);
    expect(await screen.findByText(t('subscriptions.plans_title'))).toBeInTheDocument();
    expect(screen.getByText(t('subscriptions.lead'))).toBeInTheDocument();
    expect(screen.getByText(t('subscriptions.refund_action_absent_note'))).toBeInTheDocument();
    expect(screen.getByText(t('subscriptions.price_note'))).toBeInTheDocument();
    // the stores own the prices: none are shown
    expect(screen.queryByText(/₹/)).toBeNull();
    expect(within(plansTable()).getByRole('columnheader', { name: t('subscriptions.col_google_play_id') })).toBeInTheDocument();
    expect(within(plansTable()).getByRole('rowheader', { name: t('subscriptions.billing_monthly') })).toBeInTheDocument();
    const subs = screen.getByRole('table', { name: t('subscriptions.subscribers_title') });
    expect(within(subs).getAllByRole('row').length - 1).toBe(Math.min(db().subscribers.length, 25));
    expect(within(subs).getByText('Aarav S.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: t('subscriptions.subscribers_count', { n: db().subscribers.length }) })).toBeInTheDocument();
    expect(document.querySelector('.tag-sample')).not.toBeNull();
    expect(screen.queryByRole('button', { name: /refund/i })).toBeNull();
  });

  it('product IDs: a set ID shows as text, an empty one as a "Not set" tag', async () => {
    devSignInAs('admin');
    // the fake backend has no store IDs set, so this one answer carries one
    const fake = createFakeApi();
    __setApiForTests({
      ...fake,
      subscriptions: {
        get: async (o) => ({
          ...(await fake.subscriptions.get(o)),
          plans: [{ id: 'premium', products: [{ key: 'monthly', period: 'month', play_product_id: 'premium_monthly_test', app_store_product_id: null }] }],
        }),
      },
    });
    renderScreen(<SubscriptionsScreen />);
    await screen.findByText(t('subscriptions.plans_title'));
    const row = within(plansTable()).getByRole('rowheader', { name: t('subscriptions.billing_monthly') }).closest('tr')!;
    const [play, apple] = within(row).getAllByRole('cell');
    expect(play).toHaveTextContent('premium_monthly_test');
    expect(play.querySelector('.tag')).toBeNull();
    expect(apple.querySelector('.tag')).toHaveTextContent(t('subscriptions.product_id_not_set'));
  });

  it('what Premium unlocks: the AI coach and the count and names of the published Premium programs from the data', async () => {
    devSignInAs('admin');
    renderScreen(<SubscriptionsScreen />);
    await screen.findByText(t('subscriptions.unlocks_title'));
    const premium = db().programs.filter((p) => p.access === 'premium');
    expect(premium.length).toBeGreaterThan(0);
    expect(screen.getByText(t('subscriptions.unlocks_coach'))).toBeInTheDocument();
    expect(screen.getByText(tn('subscriptions.unlocks_programs', premium.length))).toBeInTheDocument();
    expect(screen.getByText(tn('subscriptions.unlocks_programs_help', premium.length))).toBeInTheDocument();
    for (const p of premium) expect(screen.getByText(new RegExp(p.name.replace(/[()]/g, '\\$&')))).toBeInTheDocument();
  });

  it('no subscribers: the dashed empty state with its title and line; no table, no pager, no Export', async () => {
    devSignInAs('admin');
    db().subscribers = [];
    renderScreen(<SubscriptionsScreen />);
    expect(await screen.findByText(t('subscriptions.empty_title'))).toBeInTheDocument();
    expect(screen.getByText(t('subscriptions.empty_body')).closest('.empty-dashed')).not.toBeNull();
    expect(screen.getByRole('heading', { name: t('subscriptions.subscribers_count', { n: 0 }) })).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: t('subscriptions.subscribers_title') })).toBeNull();
    // there is no subscribers export in the API, so no Export button at all (no dummy buttons)
    expect(screen.queryByRole('button', { name: /export/i })).toBeNull();
  });
});
