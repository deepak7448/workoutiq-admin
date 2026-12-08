/* Status and plan tags (icon + word, never colour alone). */
import { t } from '@/shared/copy';
import type { Plan, UserStatus } from '@/shared/types/data';
import { Tag } from '@/shared/ui/Tag';

export function UserStatusTag({ status }: { status: UserStatus }) {
  return status === 'suspended'
    ? <Tag icon="block" tone="bad">{t('users.status_suspended')}</Tag>
    : <Tag icon="check_circle" tone="ok">{t('users.status_active')}</Tag>;
}

export function PlanTag({ plan }: { plan: Plan }) {
  return plan === 'premium' ? <Tag icon="workspace_premium" tone="strong">{t('users.plan_premium')}</Tag> : <Tag>{t('users.plan_free')}</Tag>;
}
