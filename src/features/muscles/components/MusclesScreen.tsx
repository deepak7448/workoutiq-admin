'use client';
/* Muscles & groups (prototype 4 + 4b): search, group filter and the muscle table (name + common name, group,
   location, exercises mapped (a link to those exercises), live mesh IDs), Create muscle group for roles that can
   create, and the groups card (rename / delete an empty custom group). Muscles themselves are never deleted.
   The server searches, filters and sends 25 muscles a page in id order (usePages + Pager); a page can hold several
   groups, so the table is flat with a Group column. The groups card counts every muscle (muscles.all). */
import { useMemo, useState } from 'react';
import { t, tn } from '@/shared/copy';
import { usePages } from '@/shared/hooks/usePages';
import type { AdminApi } from '@/shared/lib/api';
import { useQuery } from '@/shared/lib/api/query';
import type { MuscleSummary } from '@/shared/lib/api/types';
import { PageHeader } from '@/shared/layout/PageHeader';
import { AppLink } from '@/shared/store/navGuard';
import type { Muscle, MuscleGroup } from '@/shared/types/admin';
import type { Id } from '@/shared/types/data';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { SelectField } from '@/shared/ui/Field';
import { Pager } from '@/shared/ui/Pager';
import { SearchField } from '@/shared/ui/SearchField';
import { TablePanel } from '@/shared/ui/TablePanel';
import { EmptyState, LoadState, NoMatchState } from '@/shared/ui/States';
import { NoCreateNote, useCan } from '@/features/auth/components/Can';
import { meshesOf } from '@/shared/anatomy/body';
import { groupOptions } from '../lib/group';
import { GroupDialog } from './GroupDialog';
import { GroupsCard } from './GroupsCard';

const load = async (api: AdminApi, signal: AbortSignal) => {
  const [muscles, groups, summary] = await Promise.all([api.muscles.all({ signal }), api.muscles.groups({ signal }), api.muscles.summary({ signal })]);
  return { muscles, groups, summary };
};

export function MusclesScreen() {
  const q = useQuery('muscles:screen', load);
  const canCreate = useCan('muscles', 'create');
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<MuscleGroup | null>(null);
  return (
    <div className="screen">
      <PageHeader title={t('muscles.title')}
        actions={canCreate ? <Button variant="primary" icon="add" onClick={() => setOpen(true)}>{t('muscles.add_group')}</Button> : <NoCreateNote area="muscles" />} />
      <LoadState q={q} area="muscles">{(d) => <>
        <MuscleTable groups={d.groups} summary={d.summary} created={created} />
        <GroupsCard groups={d.groups} muscles={d.muscles} />
      </>}</LoadState>
      {canCreate && q.data && (
        <GroupDialog open={open} groups={q.data.groups} onClose={() => setOpen(false)} onSaved={(g) => { setOpen(false); setCreated(g); }} />
      )}
    </div>
  );
}

function MuscleTable({ groups, summary, created }: { groups: MuscleGroup[]; summary: Record<Id, MuscleSummary>; created: MuscleGroup | null }) {
  const [text, setText] = useState('');
  const [group, setGroup] = useState('');
  // a new group is selected in the filter once (the prototype shows the new, empty group)
  const [seen, setSeen] = useState<MuscleGroup | null>(null);
  if (created !== seen) { setSeen(created); if (created) { setGroup(created.id); setText(''); } }
  const list = usePages('muscles', (api, o) => api.muscles.list(o), { group }, { search: text });

  const groupName = useMemo(() => new Map(groups.map((g) => [g.id, g.display_name])), [groups]);
  const columns = useMemo<Column<Muscle>[]>(() => [
    { id: 'name', header: t('muscles.col_name'), rowHeader: true, cell: (m) => <><AppLink className="lnk" href={`/muscles/${m.id}`}>{m.display_name}</AppLink><div className="cap">{m.common_name}</div></> },
    { id: 'group', header: t('muscles.col_group'), cell: (m) => groupName.get(m.group) ?? m.group },
    { id: 'location', header: t('muscles.col_location'), wrap: true, cell: (m) => m.location },
    {
      id: 'exercises', header: t('muscles.col_exercises'), num: true,
      cell: (m) => {
        const n = summary[m.id]?.exercises ?? 0;
        return n
          ? <AppLink className="lnk" href={`/exercises?muscle=${encodeURIComponent(m.id)}`} aria-label={tn('muscles.exercises_link', n, { name: m.display_name })}>{n}</AppLink>
          : 0;
      },
    },
    { id: 'mesh', header: t('muscles.col_mesh_id'), cell: (m) => <span className="mono cap">{meshesOf(m.id).join(', ')}</span> },
  ], [groupName, summary]);

  const filtered = Boolean(text.trim() || group);
  const clear = () => { setText(''); setGroup(''); };
  return (
    <>
      <TablePanel toolbar={<>
        <SearchField id="m-q" label={t('muscles.search_label')} placeholder={t('muscles.search_placeholder')} value={text} onChange={setText} />
        <SelectField id="m-grp" label={t('muscles.filter_group')} placeholder={t('common.all')} value={group} onChange={(e) => setGroup(e.target.value)}
          options={groupOptions(groups)} />
        {filtered && <Button variant="ghost" onClick={clear}>{t('common.clear_filters')}</Button>}
      </>}>
        <LoadState q={list.query} area="muscles">{(page) => (
          <>
            <DataTable rows={page.items} columns={columns} rowKey={(m) => m.id} label={t('muscles.title')}
              server={{ onSort: list.sortBy, busy: list.busy }}
              empty={group && !text.trim()
                ? <EmptyState text={t('muscles.group_empty')} action={<Button onClick={clear}>{t('muscles.group_empty_action')}</Button>} />
                : <NoMatchState text={t('muscles.empty_title')} clearLabel={t('muscles.empty_action')} onClear={clear} />} />
            <Pager pager={list.pager} />
          </>
        )}</LoadState>
      </TablePanel>
    </>
  );
}
