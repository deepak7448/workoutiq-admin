'use client';
/* User details: the Account actions card, one row per action the signed-in person can really do (userActions).
   Destructive rows have the danger tone (red words and outline, never a red fill). Each action is confirmed by the
   screen's dialogs. Plan and role are changed in Account details, so they aren't repeated here (user 2026-12-25). */
import type { ReactNode } from 'react';
import { t } from '@/shared/copy';
import type { AdminUser } from '@/shared/types/admin';
import { Card } from '@/shared/ui/Card';
import { Icon, IconTile, type IconName } from '@/shared/ui/Icon';
import type { UserActions } from '../lib/users';

function ActionRow({ icon, danger, onClick, children }: { icon: IconName; danger?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <li>
      <button type="button" className={`action-row${danger ? ' action-row-danger' : ''}`} onClick={onClick}>
        <IconTile name={icon} tone={danger ? 'red' : 'accent'} />
        <span className="action-row-label">{children}</span>
        <Icon name="chevron_right" className="action-row-chev" />
      </button>
    </li>
  );
}

export function AccountActionsCard({ u, actions, onReset, onStatus, onDelete }: {
  u: AdminUser; actions: UserActions; onReset: () => void; onStatus: () => void; onDelete: () => void;
}) {
  const suspend = u.status === 'active';
  return (
    <Card title={t('users.card_actions')} titleId="user-actions-t" icon="settings">
      <ul className="action-list">
        {actions.reset && <ActionRow icon="key" onClick={onReset}>{t('users.reset_password')}</ActionRow>}
        {actions.status && (
          <ActionRow icon={suspend ? 'block' : 'settings_backup_restore'} danger={suspend} onClick={onStatus}>
            {t(suspend ? 'users.suspend_account' : 'users.restore_account')}
          </ActionRow>
        )}
        {actions.delete && <ActionRow icon="delete" danger onClick={onDelete}>{t('users.delete_account')}</ActionRow>}
      </ul>
    </Card>
  );
}
