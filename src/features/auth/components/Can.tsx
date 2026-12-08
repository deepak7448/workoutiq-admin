'use client';
/* RBAC in the UI (mirrors the server; the server still checks every call):
   <Can area="exercises" action="create">…</Can> renders children only when the role may do it: actions a role lacks
   are hidden, not disabled. <NoCreateNote> is the line a view-only role sees where the Add button would be. */
import type { ReactNode } from 'react';
import { t, tk } from '@/shared/copy';
import { can } from '@/shared/lib/rbac';
import type { Action, Area } from '@/shared/types/data';
import { NoteBox } from '@/shared/ui/States';
import { useSession } from '../lib/session';

export function useCan(area: Area, action: Action): boolean {
  return can(useSession()?.role, area, action);
}

export function Can({ area, action, children, otherwise = null }: { area: Area; action: Action; children: ReactNode; otherwise?: ReactNode }) {
  return <>{useCan(area, action) ? children : otherwise}</>;
}

type ItemsArea = 'exercises' | 'programs' | 'nutrition' | 'muscles' | 'featured';
export function NoCreateNote({ area }: { area: ItemsArea }) {
  return <NoteBox icon="lock">{t('access.no_create', { items: tk(`access.area_items.${area}`) })}</NoteBox>;
}
