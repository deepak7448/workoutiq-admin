/* Pure rules of the dashboard: the date range (remembered per browser), the Needs attention rows and the Quick
   actions a role may use. */
import type { CopyKey } from '@/shared/copy';
import type { DashboardData, DashboardDays } from '@/shared/lib/api/types';
import { can } from '@/shared/lib/rbac';
import { AREA_ICONS } from '@/shared/layout/SideNav';
import { readJson, STORAGE_KEYS, writeJson } from '@/shared/storage';
import type { Action, Area, StaffRole } from '@/shared/types/data';
import type { IconName, Tone } from '@/shared/ui/Icon';

export const RANGE_DAYS: readonly DashboardDays[] = [7, 14, 30, 90];
const DEFAULT_DAYS: DashboardDays = 14;

/** The saved range is untrusted (browser storage): anything but one of the four ranges is the default. */
export function savedDays(): DashboardDays {
  const saved = readJson<unknown>(STORAGE_KEYS.dashboardDays);
  return RANGE_DAYS.find((d) => d === saved) ?? DEFAULT_DAYS;
}

export const saveDays = (days: DashboardDays) => writeJson(STORAGE_KEYS.dashboardDays, days);

type Role = StaffRole | null | undefined;

interface AttentionDef {
  id: keyof DashboardData['attention'];
  area: Area;
  href: string;
  icon: IconName;
  tone: Tone;
  text: CopyKey;
  note: CopyKey;
}
export interface AttentionRow extends AttentionDef { count: number }

const ATTENTION: AttentionDef[] = [
  { id: 'missing_media', area: 'media', href: '/media', icon: 'perm_media', tone: 'accent', text: 'dashboard.attention_media', note: 'dashboard.attention_media_note' },
  { id: 'drafts', area: 'exercises', href: '/exercises?status=draft', icon: 'edit_note', tone: 'violet', text: 'dashboard.attention_drafts', note: 'dashboard.attention_drafts_note' },
  { id: 'open_reports', area: 'reports', href: '/reports', icon: 'flag', tone: 'red', text: 'dashboard.attention_reports', note: 'dashboard.attention_reports_note' },
];

/** The rows with something to do that this role can open (a row with 0, or in an area the role can't see, is left
    out). Their sum is the Pending tasks tile, so the tile and the card always agree. */
export function attentionRows(attention: DashboardData['attention'], role: Role): AttentionRow[] {
  return ATTENTION
    .filter((row) => attention[row.id] > 0 && can(role, row.area, 'view'))
    .map((row) => ({ ...row, count: attention[row.id] }));
}

export interface QuickAction { href: string; icon: IconName; label: CopyKey; area: Area; action: Action }

/* "Add user" is not here: the admin has no page that creates a user or staff account. */
const QUICK_ACTIONS: QuickAction[] = [
  { href: '/exercises/new', icon: AREA_ICONS.exercises, label: 'dashboard.quick_add_exercise', area: 'exercises', action: 'create' },
  { href: '/programs/new', icon: AREA_ICONS.programs, label: 'dashboard.quick_add_program', area: 'programs', action: 'create' },
  { href: '/muscles', icon: AREA_ICONS.muscles, label: 'dashboard.quick_muscles', area: 'muscles', action: 'edit' },
  { href: '/nutrition', icon: AREA_ICONS.nutrition, label: 'dashboard.quick_nutrition', area: 'nutrition', action: 'edit' },
  { href: '/featured', icon: AREA_ICONS.featured, label: 'dashboard.quick_featured', area: 'featured', action: 'edit' },
  { href: '/config', icon: AREA_ICONS.config, label: 'dashboard.quick_config', area: 'config', action: 'edit' },
];

export const quickActionsFor = (role: Role) => QUICK_ACTIONS.filter((a) => can(role, a.area, a.action));
