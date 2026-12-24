'use client';
/* Muscle groups (prototype 4 gap from v0.9): each group with its muscle count and type. Rename for roles that can
   edit muscles; Delete for roles that can delete, on custom groups with no muscles only (built-in groups come from
   the app; a group with muscles would orphan them). The server archives it: it leaves every list and its name is never
   given out again. The API re-checks both rules, RBAC included, and audits. */
import { useMemo, useState } from 'react';
import { useCan } from '@/features/auth/components/Can';
import { t } from '@/shared/copy';
import type { AdminMuscleGroup } from '@/shared/lib/api/types';
import { getApi, type ApiError } from '@/shared/lib/api';
import { msgText } from '@/shared/lib/api/msg';
import { useToast } from '@/shared/store/toast';
import type { Muscle } from '@/shared/types/admin';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { NoteBox } from '@/shared/ui/States';
import { Tag } from '@/shared/ui/Tag';
import { GroupDialog } from './GroupDialog';

interface Row { g: AdminMuscleGroup; n: number }

// The server's 404 key is generic, so a group that is already gone says so in this screen's words.
const refusedText = (e: ApiError) => (e.kind === 'not_found' ? t('muscles.group_not_found') : e.msg ? msgText(e.msg) : '');

export function GroupsCard({ groups, muscles }: { groups: AdminMuscleGroup[]; muscles: Muscle[] }) {
  const canEdit = useCan('muscles', 'edit');
  const canDelete = useCan('muscles', 'delete');
  const toast = useToast();
  const [renaming, setRenaming] = useState<AdminMuscleGroup | null>(null);
  const [deleting, setDeleting] = useState<AdminMuscleGroup | null>(null);
  const [blocked, setBlocked] = useState('');

  const rows = useMemo<Row[]>(() => {
    const count = new Map<string, number>();
    for (const m of muscles) count.set(m.group, (count.get(m.group) ?? 0) + 1);
    return [...groups].sort((a, b) => a.order - b.order).map((g) => ({ g, n: count.get(g.id) ?? 0 }));
  }, [groups, muscles]);

  const columns = useMemo<Column<Row>[]>(() => [
    { id: 'name', header: t('muscles.col_group_name'), rowHeader: true, cell: ({ g }) => g.display_name },
    { id: 'n', header: t('muscles.col_group_muscles'), num: true, cell: ({ n }) => n },
    { id: 'kind', header: t('muscles.col_group_kind'), cell: ({ g }) => <Tag>{t(g.custom ? 'muscles.group_kind_custom' : 'muscles.group_kind_builtin')}</Tag> },
    ...(canEdit || canDelete ? [{
      id: 'actions', header: t('common.col_actions'), nowrap: true,
      cell: ({ g, n }: Row) => (
        <div className="row-x nw">
          {canEdit && <Button size="sm" icon="edit" aria-label={t('muscles.rename_group_for', { name: g.display_name })} onClick={() => setRenaming(g)}>{t('muscles.rename_group')}</Button>}
          {canDelete && g.custom && n === 0 && (
            <Button size="sm" variant="danger" icon="delete" aria-label={t('muscles.delete_group_for', { name: g.display_name })} onClick={() => { setBlocked(''); setDeleting(g); }}>{t('muscles.delete_group')}</Button>
          )}
        </div>
      ),
    }] : []),
  ], [canEdit, canDelete]);

  return (
    <Card title={t('muscles.groups_title')} titleId="mgroups-h" className="sec">
      <div className="ana-gap"><NoteBox icon="info">{t('muscles.group_builtin_note')}</NoteBox></div>
      <DataTable rows={rows} columns={columns} rowKey={(r) => r.g.id} label={t('muscles.groups_label')} hideCount />
      {canEdit && (
        <GroupDialog open={renaming !== null} group={renaming} groups={groups} onClose={() => setRenaming(null)} onSaved={() => setRenaming(null)} />
      )}
      {deleting && (
        <ConfirmDialog open id="grp-delete" danger title={t('muscles.delete_group_title', { name: deleting.display_name })}
          body={t('muscles.delete_group_body', { name: deleting.display_name })} confirmLabel={t('muscles.delete_group_confirm')}
          onCancel={() => setDeleting(null)}
          run={(signal) => getApi().muscles.deleteGroup(deleting.id, { signal })}
          onDone={() => { setDeleting(null); toast.show(t('muscles.toast_group_deleted'), 'success'); }}
          onError={(e) => { setDeleting(null); setBlocked(refusedText(e)); }} />
      )}
      {blocked && <p className="st-act sec-sm" role="alert">{blocked}</p>}
    </Card>
  );
}
