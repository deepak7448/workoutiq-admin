'use client';
/* A row's ⋮ menu on the Nutrition list, with only what the role may do: Edit and Delete. Delete asks first (the
   editor's confirm); a refused delete (the food is featured) says why in a toast. A role with neither sees no menu. */
import { useState } from 'react';
import { t } from '@/shared/copy';
import { getApi } from '@/shared/lib/api';
import { msgText } from '@/shared/lib/api/msg';
import { useGuardedNavigate } from '@/shared/store/navGuard';
import { useToast } from '@/shared/store/toast';
import type { Food } from '@/shared/types/data';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { MenuButton, type MenuItem } from '@/shared/ui/MenuButton';
import { useCan } from '@/features/auth/components/Can';

/** One delete dialog for the whole list; each row's menu opens it. `cell` is null when the role has no row actions. */
export function useFoodRowActions() {
  const toast = useToast();
  const go = useGuardedNavigate();
  const canEdit = useCan('nutrition', 'edit');
  const canDelete = useCan('nutrition', 'delete');
  const [deleting, setDeleting] = useState<Food | null>(null);

  const items = (f: Food): MenuItem[] => {
    const out: MenuItem[] = [];
    if (canEdit) out.push({ id: 'edit', label: t('common.edit'), icon: 'edit', onSelect: () => go(`/nutrition/${encodeURIComponent(f.id)}`) });
    if (canDelete) out.push({ id: 'delete', label: t('common.delete'), icon: 'delete', danger: true, onSelect: () => setDeleting(f) });
    return out;
  };

  const cell = canEdit || canDelete
    ? (f: Food) => <MenuButton iconOnly icon="more_vert" label={t('nutrition.more_actions', { name: f.display_name })} items={items(f)} />
    : null;

  const dialog = deleting && (
    <ConfirmDialog open id="food-row-delete" danger title={t('nutrition.delete_title', { name: deleting.display_name })} body={t('nutrition.delete_body')}
      confirmLabel={t('nutrition.delete_confirm')} onCancel={() => setDeleting(null)}
      run={(signal) => getApi().foods.delete(deleting.id, { signal })}
      onDone={() => { setDeleting(null); toast.show(t('nutrition.toast_deleted'), 'success', { key: 'food-row' }); }}
      onError={(err) => {
        setDeleting(null);
        const reason = err.msg ? msgText(err.msg) : '';
        toast.show(t('nutrition.delete_blocked', { name: deleting.display_name, reason }), 'warning', { key: 'food-row' });
      }} />
  );

  return { cell, dialog };
}
