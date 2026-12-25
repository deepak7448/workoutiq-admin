/* Status, plan and role tags (icon + word, never colour alone). */
import { t } from '@/shared/copy';
import { roleLabel } from '@/shared/lib/people';
import type { Plan, UserRole, UserStatus } from '@/shared/types/data';
import type { IconName } from '@/shared/ui/Icon';
import { Tag, type TagTone } from '@/shared/ui/Tag';

export function UserStatusTag({ status }: { status: UserStatus }) {
  return status === 'suspended'
    ? <Tag icon="block" tone="bad">{t('users.status_suspended')}</Tag>
    : <Tag icon="check_circle" tone="ok">{t('users.status_active')}</Tag>;
}

export function PlanTag({ plan }: { plan: Plan }) {
  return plan === 'premium' ? <Tag icon="crown" tone="gold">{t('users.plan_premium')}</Tag> : <Tag>{t('users.plan_free')}</Tag>;
}

const STAFF_TAGS: Record<Exclude<UserRole, 'user'>, { icon: IconName; tone: TagTone }> = {
  admin: { icon: 'shield_check', tone: 'accent' },
  content_editor: { icon: 'edit_note', tone: 'violet' },
  support: { icon: 'badge', tone: 'neutral' },
};

/** Staff roles stand out as tags; an app user's role (most rows), or one the admin doesn't know yet, stays plain text
    unless `asTag` (the User details tag row, where every fact is a tag). */
export function RoleTag({ role, asTag }: { role: UserRole; asTag?: boolean }) {
  const tag = role === 'user' ? undefined : STAFF_TAGS[role];
  if (!tag) return asTag ? <Tag>{roleLabel(role)}</Tag> : <>{roleLabel(role)}</>;
  return <Tag icon={tag.icon} tone={tag.tone}>{roleLabel(role)}</Tag>;
}
