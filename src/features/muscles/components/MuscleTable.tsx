'use client';
/* The muscle table (Muscles tab): search + Group filter, then name (+ common name), group tag, description (the
   muscle's location sentence), exercises mapped (a link to those exercises), live mesh IDs and Edit. The server
   searches, filters and sends 25 muscles a page in id order (usePages + Pager); a page can hold several groups, so
   the table is flat with a Group column. Muscles are never deleted, so Edit (roles that can edit) is the only action. */
import { useMemo, useState } from 'react';
import { useCan } from '@/features/auth/components/Can';
import { t, tn } from '@/shared/copy';
import { usePages } from '@/shared/hooks/usePages';
import type { AdminMuscleGroup, MuscleSummary } from '@/shared/lib/api/types';
import { AppLink } from '@/shared/store/navGuard';
import type { Muscle } from '@/shared/types/admin';
import type { Id } from '@/shared/types/data';
import { Button } from '@/shared/ui/Button';
import { CardHead } from '@/shared/ui/Card';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { LinkButton } from '@/shared/ui/LinkButton';
import { Pager } from '@/shared/ui/Pager';
import { SearchField } from '@/shared/ui/SearchField';
import { SelectMenuField } from '@/shared/ui/SelectMenu';
import { TablePanel } from '@/shared/ui/TablePanel';
import { Tag } from '@/shared/ui/Tag';
import { EmptyState, LoadState, NoMatchState } from '@/shared/ui/States';
import { meshesOf } from '@/shared/anatomy/body';
import { groupOptions } from '../lib/group';

const TITLE_ID = 'mtable-h';

interface Props {
  groups: AdminMuscleGroup[];
  summary: Record<Id, MuscleSummary>;
  /** The Group filter ('' = all); the group cards above set it too. */
  group: string;
  onGroup: (id: string) => void;
}

export function MuscleTable({ groups, summary, group, onGroup }: Props) {
  const canEdit = useCan('muscles', 'edit');
  const [text, setText] = useState('');
  const list = usePages('muscles', (api, o) => api.muscles.list(o), { group }, { search: text, numbered: true, fresh: true });
  const options = useMemo(() => groupOptions(groups), [groups]);

  const groupName = useMemo(() => new Map(groups.map((g) => [g.id, g.display_name])), [groups]);
  const columns = useMemo<Column<Muscle>[]>(() => [
    { id: 'name', header: t('muscles.col_name'), rowHeader: true, cell: (m) => <><AppLink className="lnk" href={`/muscles/${m.id}`}>{m.display_name}</AppLink><div className="cap">{m.common_name}</div></> },
    { id: 'group', header: t('muscles.col_group'), cell: (m) => <Tag tone="accent">{groupName.get(m.group) ?? m.group}</Tag> },
    { id: 'description', header: t('muscles.col_description'), wrap: true, cell: (m) => m.location },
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
    // roles that can't edit open the read-only view from the name, so they get no Edit
    ...(canEdit ? [{
      id: 'actions', header: t('common.col_actions'), nowrap: true,
      cell: (m: Muscle) => <LinkButton href={`/muscles/${m.id}`} size="sm" variant="quiet" icon="edit" label={t('muscles.edit_muscle_for', { name: m.display_name })}>{t('muscles.edit_muscle')}</LinkButton>,
    }] : []),
  ], [groupName, summary, canEdit]);

  const filtered = Boolean(text.trim() || group);
  const clear = () => { setText(''); onGroup(''); };
  const total = list.query.data ? list.pager.total : null;
  return (
    <TablePanel labelledBy={TITLE_ID}
      head={<CardHead titleId={TITLE_ID} icon="accessibility_new" tone="accent" lead={t('muscles.table_lead')}
        title={total === null ? t('muscles.tab_muscles') : t('muscles.table_title', { n: total })} />}
      toolbar={<>
        <SearchField id="m-q" label={t('muscles.search_label')} placeholder={t('muscles.search_placeholder')} value={text} onChange={setText} />
        <SelectMenuField filter id="m-grp" label={t('muscles.filter_group')} placeholder={t('common.all')} value={group} onChange={onGroup} options={options} />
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
  );
}
