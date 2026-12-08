'use client';
/* 12 Subscriptions (a labelled prototype mock): plans with example prices, what Premium unlocks, and the sample
   subscribers. Read only: purchases and refunds happen in Google Play and the App Store, so there is no refund
   button. */
import { useMemo } from 'react';
import { t } from '@/shared/copy';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useQuery } from '@/shared/lib/api/query';
import type { SubscriptionsData } from '@/shared/lib/api/types';
import { fmtDate } from '@/shared/lib/format';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { Icon } from '@/shared/ui/Icon';
import { LoadState, NoteBox } from '@/shared/ui/States';
import { SampleTag, Tag } from '@/shared/ui/Tag';
import { CardTitle } from '@/shared/ui/Card';

type Sub = SubscriptionsData['subscribers'][number];

const STORE = { google_play: 'subscriptions.store_google_play', app_store: 'subscriptions.store_app_store' } as const;
const BILLING = { monthly: 'subscriptions.billing_monthly', yearly: 'subscriptions.billing_yearly' } as const;
const NONE = <><span aria-hidden="true">—</span><span className="sr-only">{t('common.none')}</span></>;

const COLUMNS: Column<Sub>[] = [
  { id: 'user', header: t('subscriptions.col_user'), cell: (s) => s.display_name, rowHeader: true, sortValue: (s) => s.display_name },
  { id: 'billing', header: t('subscriptions.col_billing'), cell: (s) => <>{t(BILLING[s.price_id])} · <span className="mono">₹{s.amount_inr}</span></>, sortValue: (s) => s.amount_inr },
  { id: 'store', header: t('subscriptions.col_store'), cell: (s) => t(STORE[s.store]), sortValue: (s) => s.store },
  { id: 'started', header: t('subscriptions.col_started'), cell: (s) => fmtDate(s.started_on), sortValue: (s) => s.started_on },
  {
    id: 'renews', header: t('subscriptions.col_renews'), sortValue: (s) => s.renews_on ?? s.access_until ?? '',
    cell: (s) => (s.renews_on ? fmtDate(s.renews_on) : t('subscriptions.access_until', { date: fmtDate(s.access_until) })),
  },
  {
    id: 'status', header: t('subscriptions.col_status'), sortValue: (s) => s.status,
    cell: (s) => (s.status === 'active'
      ? <Tag icon="check_circle" tone="ok">{t('subscriptions.status_active')}</Tag>
      : <Tag icon="cancel">{t('subscriptions.status_cancelled')}</Tag>),
  },
];

function Plans({ plans }: { plans: SubscriptionsData['plans'] }) {
  return (
    <section className="card" aria-labelledby="plans-t">
      <CardTitle id="plans-t">{t('subscriptions.plans_title')}</CardTitle>
      <p className="help help-below">{t('subscriptions.price_note')}</p>
      <div className="tbl-wrap">
        <table className="tbl" aria-labelledby="plans-t">
          <thead><tr><th scope="col">{t('subscriptions.col_plan')}</th><th scope="col">{t('subscriptions.col_price')}</th></tr></thead>
          <tbody>
            {plans.flatMap((p) => (p.prices?.length
              ? p.prices.map((pr) => (
                <tr key={`${p.id}-${pr.id}`}>
                  <th scope="row">{`${p.name}, ${pr.label}`}</th>
                  <td>
                    <span className="mono">{t(pr.period === 'year' ? 'subscriptions.price_yearly' : 'subscriptions.price_monthly', { amount: pr.amount_inr })}</span>{' '}
                    {pr.example && <Tag>{t('common.example_price_tag')}</Tag>}
                  </td>
                </tr>
              ))
              : [<tr key={p.id}><th scope="row">{p.name}</th><td>{NONE}</td></tr>]))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Body({ d }: { d: SubscriptionsData }) {
  const programList = useMemo(() => d.premiumPrograms.map((p) => p.name).join(', '), [d.premiumPrograms]);
  return (
    <>
      <div className="gap-below">
        <NoteBox>{`${t('subscriptions.mock_note')} ${t('subscriptions.refund_action_absent_note')}`}</NoteBox>
      </div>
      <div className="cols">
        <Plans plans={d.plans} />
        <section className="card" aria-labelledby="unlocks-t">
          <CardTitle id="unlocks-t">{t('subscriptions.unlocks_title')}</CardTitle>
          <ul className="icon-list">
            <li><Icon name="smart_toy" />{t('subscriptions.unlocks_coach')}</li>
            <li><Icon name="calendar_month" />{t('subscriptions.unlocks_programs', { n: d.premiumPrograms.length })}</li>
          </ul>
          {programList && <p className="help card-actions">{t('subscriptions.unlocks_programs_list', { list: programList })}</p>}
        </section>
      </div>
      <section className="card sec" aria-labelledby="subs-t">
        <div className="card-head">
          <CardTitle id="subs-t">{t('subscriptions.subscribers_title')}</CardTitle>
          <SampleTag />
        </div>
        {d.subscribers.length
          ? <DataTable label={t('subscriptions.subscribers_title')} rows={d.subscribers} rowKey={(s) => s.user_id} columns={COLUMNS} />
          : <p className="muted">{t('subscriptions.empty_title')}</p>}
      </section>
    </>
  );
}

export function SubscriptionsScreen() {
  const q = useQuery('subscriptions', (api, signal) => api.subscriptions.get({ signal }));
  return (
    <div className="screen">
      <PageHeader title={t('subscriptions.title')} tags={<Tag icon="science">{t('common.prototype_mock_tag')}</Tag>} />
      <LoadState q={q} area="subscriptions" shape="cards">{(d) => <Body d={d} />}</LoadState>
    </div>
  );
}
