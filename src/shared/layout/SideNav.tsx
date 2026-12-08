'use client';
/* The admin nav: one link per area the role can VIEW (roles.matrix), in spec §21 order. The current area is
   aria-current="page" (neutral selected style; the accent stays for each screen's one primary action). */
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { t, tk } from '@/shared/copy';
import { AREA_PATHS, areaForPath, visibleAreas } from '@/shared/lib/rbac';
import { AppLink } from '@/shared/store/navGuard';
import type { StaffRole } from '@/shared/types/data';
import { Icon, type IconName } from '@/shared/ui/Icon';
import { Brand } from './Brand';

export const AREA_ICONS = {
  dashboard: 'space_dashboard', users: 'group', exercises: 'fitness_center', muscles: 'accessibility_new', mapping: 'link',
  anatomy: 'view_in_ar', media: 'perm_media', programs: 'calendar_month', nutrition: 'restaurant', featured: 'star',
  reports: 'flag', subscriptions: 'workspace_premium', config: 'tune',
} as const satisfies Record<string, IconName>;

export function SideNav({ role, onNavigate, footer }: { role: StaffRole; onNavigate?: () => void; footer?: React.ReactNode }) {
  const path = usePathname();
  const current = areaForPath(path);
  const [tipOff, setTipOff] = useState(false);
  return (
    <nav className="anav" aria-label={t('nav.label')} data-tipoff={tipOff || undefined}
      onKeyDown={(e) => { if (e.key === 'Escape') setTipOff(true); }}
      onPointerOver={() => setTipOff(false)} onFocus={() => setTipOff(false)}>
      <Brand />
      <ul className="stack-nav">
        {visibleAreas(role).map((a) => (
          <li key={a}>
            <AppLink href={AREA_PATHS[a]} className="nv" aria-current={a === current ? 'page' : undefined} onClick={onNavigate}>
              <Icon name={AREA_ICONS[a]} fill={a === current} />
              <span className="nv-lbl">{tk(`nav.${a}`)}</span>
            </AppLink>
          </li>
        ))}
      </ul>
      {footer && <div className="nav-foot">{footer}</div>}
    </nav>
  );
}
