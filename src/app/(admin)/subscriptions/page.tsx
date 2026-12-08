import type { Metadata } from 'next';
import { t } from '@/shared/copy';
import { SubscriptionsScreen } from '@/features/subscriptions/components/SubscriptionsScreen';

export const metadata: Metadata = { title: t('subscriptions.title') };

export default function Page() {
  return <SubscriptionsScreen />;
}
