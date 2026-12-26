'use client';
/* The four KPI tiles: Users, Exercises and Workout plans from the server, each with its change against the previous
   range when the server has one, and Pending tasks (the Needs attention rows added up). A tile links to its page
   when the role can open it; Pending tasks jumps to the Needs attention card. */
import { t, type CopyKey } from '@/shared/copy';
import type { Kpi } from '@/shared/lib/api/types';
import { can } from '@/shared/lib/rbac';
import { AREA_ICONS } from '@/shared/layout/SideNav';
import type { Area } from '@/shared/types/data';
import { StatTile } from '@/shared/ui/Card';
import type { IconName, Tone } from '@/shared/ui/Icon';
import { Trend } from '@/shared/ui/Trend';
import { useSession } from '@/features/auth/lib/session';
import { ATTENTION_ID } from './NeedsAttention';

const KPIS: Record<Kpi['id'], { label: CopyKey; icon: IconName; tone: Tone; area: Area; href: string }> = {
  users: { label: 'dashboard.count_users', icon: AREA_ICONS.users, tone: 'accent', area: 'users', href: '/users' },
  exercises: { label: 'dashboard.count_exercises', icon: AREA_ICONS.exercises, tone: 'violet', area: 'exercises', href: '/exercises' },
  programs: { label: 'dashboard.count_programs', icon: AREA_ICONS.programs, tone: 'gold', area: 'programs', href: '/programs' },
};

export function KpiTiles({ kpis, days, pending }: { kpis: Kpi[]; days: number; pending: number }) {
  const role = useSession()?.role;
  const note = t('dashboard.trend_note', { days });
  return (
    <div className="tiles">
      {/* a KPI this admin doesn't know yet (a newer server) is left out rather than shown unnamed */}
      {kpis.filter((k) => k.id in KPIS).map((k) => {
        const kpi = KPIS[k.id];
        return (
          <StatTile
            key={k.id}
            icon={kpi.icon}
            tone={kpi.tone}
            value={k.value}
            label={t(kpi.label)}
            href={can(role, kpi.area, 'view') ? kpi.href : undefined}
            trend={k.change_pct != null && <Trend pct={k.change_pct} note={note} />}
          />
        );
      })}
      <StatTile icon="layers" tone="gold" value={pending} label={t('dashboard.kpi_pending')} href={`#${ATTENTION_ID}`} />
    </div>
  );
}
