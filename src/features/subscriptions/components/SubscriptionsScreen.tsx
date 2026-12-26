'use client';
/* 12 Subscriptions (user mockup 2026-12-26): the refund note, the Premium plan's store product IDs, what Premium
   unlocks, and every subscription as the stores report it (sorted and paged by the server, 25 rows a page). Read only: purchases and refunds happen in Google Play and the App Store, so there is
   no refund button, and no prices (the stores own them). */
import { useMemo } from 'react';
import { t, tn } from '@/shared/copy';
import { usePages, type Pages } from '@/shared/hooks/usePages';
import { PageHeader } from '@/shared/layout/PageHeader';
import type { AdminApi } from '@/shared/lib/api';
import type { ListQuery, SubscriberSort, SubscriptionsData } from '@/shared/lib/api/types';
import { fmtDate } from '@/shared/lib/format';
import type { StoreProduct, StoreStatus, Subscriber } from '@/shared/types/data';
import { Card, CardHead } from '@/shared/ui/Card';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { Icon } from '@/shared/ui/Icon';
import { Pager } from '@/shared/ui/Pager';
import { EmptyState, LoadState, NoteBox } from '@/shared/ui/States';
import { SampleTag, Tag } from '@/shared/ui/Tag';

const STORE = { google_play: 'subscriptions.store_google_play', app_store: 'subscriptions.store_app_store' } as const;
const PERIOD = { month: 'subscriptions.billing_monthly', year: 'subscriptions.billing_yearly' } as const;
// Statuses that still give Premium get the "ok" tone.
const STATUS: Record<StoreStatus, { key: `subscriptions.status_${StoreStatus}`; ok: boolean }> = {
  active: { key: 'subscriptions.status_active', ok: true },
  in_grace: { key: 'subscriptions.status_in_grace', ok: true },
  on_hold: { key: 'subscriptions.status_on_hold', ok: false },
  cancelled: { key: 'subscriptions.status_cancelled', ok: false },
  expired: { key: 'subscriptions.status_expired', ok: false },
  refunded: { key: 'subscriptions.status_refunded', ok: false },
  revoked: { key: 'subscriptions.status_revoked', ok: false },
};
const NOT_SET = t('subscriptions.product_id_not_set');

const COLUMNS: Column<Subscriber>[] = [
  {
    id: 'user', header: t('subscriptions.col_user'), rowHeader: true, sortable: true,
    cell: (s) => <>{s.display_name}{s.sandbox && <> <Tag icon="science">{t('subscriptions.sandbox_tag')}</Tag></>}</>,
  },
  { id: 'product', header: t('subscriptions.col_product'), cell: (s) => <span className="mono">{s.product_key}</span>, sortable: true },
  { id: 'store', header: t('subscriptions.col_store'), cell: (s) => t(STORE[s.store]), sortable: true },
  { id: 'started', header: t('subscriptions.col_started'), cell: (s) => fmtDate(s.started_at), sortable: true },
  {
    id: 'renews', header: t('subscriptions.col_renews'), sortable: true,
    cell: (s) => (s.renews_on ? fmtDate(s.renews_on) : s.access_until ? t('subscriptions.access_until', { date: fmtDate(s.access_until) }) : t('common.none')),
  },
  {
    id: 'status', header: t('subscriptions.col_status'), sortable: true,
    cell: (s) => <Tag icon={STATUS[s.status].ok ? 'check_circle' : 'cancel'} tone={STATUS[s.status].ok ? 'ok' : undefined}>{t(STATUS[s.status].key)}</Tag>,
  },
];

function Products({ products }: { products: StoreProduct[] }) {
  const id = (v: string | null) => (v ? <span className="mono">{v}</span> : <Tag>{NOT_SET}</Tag>);
  return (
    <Card className="subs-card" icon="layers" title={t('subscriptions.plans_title')} titleId="plans-t" lead={t('subscriptions.price_note')}>
      <div className="tbl-wrap">
        <table className="tbl" aria-labelledby="plans-t">
          <thead><tr>
            <th scope="col">{t('subscriptions.col_billing')}</th>
            <th scope="col">{t('subscriptions.col_google_play_id')}</th>
            <th scope="col">{t('subscriptions.col_app_store_id')}</th>
          </tr></thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.key}>
                <th scope="row">{t(PERIOD[p.period])}</th>
                <td>{id(p.play_product_id)}</td>
                <td>{id(p.app_store_product_id)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/** What Premium unlocks: the AI coach and the Premium programs (subscription.json locked_in_prototype), counted and
    named from the server's published programs with access: premium. */
function Unlocks({ programs }: { programs: SubscriptionsData['premiumPrograms'] }) {
  const n = programs.length;
  const names = programs.map((p) => p.name).join(', ');
  return (
    <Card className="subs-card" icon="crown" tone="violet" title={t('subscriptions.unlocks_title')} titleId="unlocks-t">
      <ul className="unlock-list">
        <li><Icon name="smart_toy" /><div><b>{t('subscriptions.unlocks_coach')}</b><p>{t('subscriptions.unlocks_coach_help')}</p></div></li>
        <li><Icon name="calendar_month" /><div><b>{tn('subscriptions.unlocks_programs', n)}</b><p>{tn('subscriptions.unlocks_programs_help', n)}</p></div></li>
      </ul>
      {names && <p className="help unlock-names">{t('subscriptions.unlocks_programs_list', { list: names })}</p>}
    </Card>
  );
}

// The plans and programs come with every page of subscribers, so one request serves the whole screen.
const loadSubscribers = async (api: AdminApi, o: ListQuery<object, SubscriberSort>) => {
  const d = await api.subscriptions.get(o);
  return { ...d.subscribers, d };
};
const NO_FILTERS = {};

function Body({ d, list }: { d: SubscriptionsData; list: Pages }) {
  const products = useMemo(() => d.plans.flatMap((p) => p.products), [d.plans]);
  const total = list.pager.total ?? d.subscribers.items.length;
  return (
    <>
      <div className="gap-below"><NoteBox>{t('subscriptions.refund_action_absent_note')}</NoteBox></div>
      <div className="cols">
        <Products products={products} />
        <Unlocks programs={d.premiumPrograms} />
      </div>
      {/* no Export: the API has no subscribers export (FEATURES.md: no dummy buttons) */}
      <section className="card subs-card sec" aria-labelledby="subs-t">
        <CardHead icon="group" title={t('subscriptions.subscribers_count', { n: total })} titleId="subs-t" actions={d.sample && <SampleTag />} />
        {d.subscribers.items.length
          ? <>
            <DataTable label={t('subscriptions.subscribers_title')} rows={d.subscribers.items} rowKey={(s) => s.user_id} columns={COLUMNS}
              server={{ sort: list.sort, onSort: list.sortBy, busy: list.busy }} />
            <Pager pager={list.pager} />
          </>
          : <div className="empty-dashed"><EmptyState icon="group" tone="accent" title={t('subscriptions.empty_title')} text={t('subscriptions.empty_body')} /></div>}
      </section>
    </>
  );
}

export function SubscriptionsScreen() {
  const list = usePages('subscriptions', loadSubscribers, NO_FILTERS, { initialSort: { sort: 'started', order: 'desc' } });
  const q = list.query;
  return (
    <div className="screen">
      <PageHeader title={t('subscriptions.title')} lead={t('subscriptions.lead')} tags={q.data?.d.sample && <SampleTag />} />
      <LoadState q={q} area="subscriptions" shape="cards">{(page) => <Body d={page.d} list={list} />}</LoadState>
    </div>
  );
}
