import type { Metadata } from 'next';
import { t } from '@/shared/copy';
import { UsersScreen } from '@/features/users/components/UsersScreen';

export const metadata: Metadata = { title: t('users.title') };

export default function Page() {
  return <UsersScreen />;
}
