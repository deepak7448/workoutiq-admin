'use client';
/* Quick actions: big tiles (icon over label) that open the page for a common task. Only the tasks the signed-in role
   can do are shown; with none, the card is left out. */
import { t } from '@/shared/copy';
import { AppLink } from '@/shared/store/navGuard';
import { Card } from '@/shared/ui/Card';
import { IconTile } from '@/shared/ui/Icon';
import { useSession } from '@/features/auth/lib/session';
import { quickActionsFor } from '../lib/dashboard';

export function QuickActions() {
  const actions = quickActionsFor(useSession()?.role);
  if (!actions.length) return null;
  return (
    <Card className="quick" title={t('dashboard.quick_title')} titleId="quick-actions" icon="bolt" tone="accent" lead={t('dashboard.quick_lead')}>
      <ul className="quick-grid">
        {actions.map((a) => (
          <li key={a.href}>
            <AppLink href={a.href} className="quick-tile">
              <IconTile name={a.icon} tone="accent" />
              <span>{t(a.label)}</span>
            </AppLink>
          </li>
        ))}
      </ul>
    </Card>
  );
}
