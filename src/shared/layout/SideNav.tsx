'use client';
/* The admin nav: one link per area the role can VIEW (roles.matrix), in spec §21 order. The current area is
   aria-current="page" (neutral selected style; the accent stays for each screen's one primary action).
   User reports carries the number of open reports (the server's total for status=open, one row read; re-read after
   any change, e.g. a report resolved), read out as "3 open". No badge at 0 or when the count can't be read.
   At the foot, the admin's version (package.json, when the build says it). */
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { t, tk } from '@/shared/copy';
import { useQuery } from '@/shared/lib/api/query';
import { AREA_PATHS, areaForPath, can, visibleAreas } from '@/shared/lib/rbac';
import { AppLink } from '@/shared/store/navGuard';
import type { StaffRole } from '@/shared/types/data';
import { Icon, type IconName } from '@/shared/ui/Icon';
import { Brand } from './Brand';

export const AREA_ICONS = {
  dashboard: 'space_dashboard', users: 'group', exercises: 'fitness_center', muscles: 'accessibility_new', mapping: 'workflow',
  anatomy: 'view_in_ar', media: 'perm_media', programs: 'calendar_month', nutrition: 'restaurant', featured: 'star',
  reports: 'flag', subscriptions: 'credit_card', config: 'settings',
} as const satisfies Record<string, IconName>;

export function SideNav({ role, onNavigate }: { role: StaffRole; onNavigate?: () => void }) {
  const path = usePathname();
  const current = areaForPath(path);
  const [tipOff, setTipOff] = useState(false);
  const openReports = useOpenReports(role);
  // package.json's version, put in at build time by next.config.ts (env); without it there is no version card
  const version = process.env.APP_VERSION;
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
              {a === 'reports' && openReports > 0 && <> <Badge n={openReports} /></>}
            </AppLink>
          </li>
        ))}
      </ul>
      {version && (
        <div className="nav-foot">
          <p className="nav-ver"><b>{t('common.app_name')}</b><span>{t('shell.version', { version })}</span></p>
        </div>
      )}
    </nav>
  );
}

function useOpenReports(role: StaffRole): number {
  const q = useQuery(can(role, 'reports', 'view') ? 'nav:open-reports' : null, (api, signal) => api.reports.list({ filters: { status: 'open' }, limit: 1, signal }));
  return q.data?.total ?? 0;
}

function Badge({ n }: { n: number }) {
  return <span className="nv-badge"><span aria-hidden="true">{n}</span><span className="sr-only">{t('nav.open_reports_sr', { n })}</span></span>;
}
