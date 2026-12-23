'use client';
/* Muscles & groups (prototype 4 + 4b): search, group filter, the table split by group (name + common name, group,
   location, exercises mapped (a link to those exercises), live mesh IDs), Create muscle group for roles that can
   create, and the groups card (rename / delete an empty custom group). Muscles themselves are never deleted. */
import { useEffect, useMemo, useState } from 'react';
import { t, tn } from '@/shared/copy';
import { useDebounced } from '@/shared/hooks/useDebounced';
import type { AdminApi } from '@/shared/lib/api';
import { useQuery } from '@/shared/lib/api/query';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useAnnounce } from '@/shared/store/announce';
import { AppLink } from '@/shared/store/navGuard';
import type { MuscleGroup } from '@/shared/types/admin';
import { Button } from '@/shared/ui/Button';
import { SelectField } from '@/shared/ui/Field';
import { SearchField } from '@/shared/ui/SearchField';
import { EmptyState, LoadState } from '@/shared/ui/States';
import { NoCreateNote, useCan } from '@/features/auth/components/Can';
import { meshesOf } from '@/shared/anatomy/body';
import { groupMuscles } from '../lib/group';
import { GroupDialog } from './GroupDialog';
import { GroupsCard } from './GroupsCard';

const load = async (api: AdminApi, signal: AbortSignal) => {
  const [muscles, groups, summary] = await Promise.all([api.muscles.list({ signal }), api.muscles.groups({ signal }), api.muscles.summary({ signal })]);
  return { muscles, groups, summary };
};
type Data = Awaited<ReturnType<typeof load>>;

export function MusclesScreen() {
  const q = useQuery('muscles:list', load);
  const canCreate = useCan('muscles', 'create');
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<MuscleGroup | null>(null);
  return (
    <div className="screen">
      <PageHeader title={t('muscles.title')}
        actions={canCreate && <Button variant="primary" icon="add" onClick={() => setOpen(true)}>{t('muscles.add_group')}</Button>} />
      {!canCreate && <NoCreateNote area="muscles" />}
      <LoadState q={q} area="muscles">{(d) => <>
        <MuscleTable data={d} created={created} />
        <GroupsCard groups={d.groups} muscles={d.muscles} />
      </>}</LoadState>
      {canCreate && q.data && (
        <GroupDialog open={open} groups={q.data.groups} onClose={() => setOpen(false)} onSaved={(g) => { setOpen(false); setCreated(g); }} />
      )}
    </div>
  );
}

function MuscleTable({ data, created }: { data: Data; created: MuscleGroup | null }) {
  const [text, setText] = useState('');
  const [group, setGroup] = useState('');
  // a new group is selected in the filter once (the prototype shows the new, empty group)
  const [seen, setSeen] = useState<MuscleGroup | null>(null);
  if (created !== seen) { setSeen(created); if (created) { setGroup(created.id); setText(''); } }
  const qText = useDebounced(text);
  const say = useAnnounce();

  const groups = useMemo(() => [...data.groups].sort((a, b) => a.order - b.order), [data.groups]);
  const groupName = useMemo(() => new Map(groups.map((g) => [g.id, g.display_name])), [groups]);
  const list = useMemo(() => {
    const s = qText.trim().toLowerCase();
    return data.muscles.filter((m) => (!s || `${m.display_name} ${m.common_name}`.toLowerCase().includes(s)) && (!group || m.group === group));
  }, [data.muscles, qText, group]);
  const sections = useMemo(() => groupMuscles(list, groups), [list, groups]);
  const filtered = Boolean(qText.trim() || group);
  useEffect(() => { if (filtered) say(tn('common.results_announce', list.length)); }, [filtered, list.length, say]);
  const clear = () => { setText(''); setGroup(''); };

  return (
    <>
      <div className="toolbar">
        <SearchField id="m-q" label={t('muscles.search_label')} placeholder={t('muscles.search_placeholder')} value={text} onChange={setText} />
        <SelectField id="m-grp" label={t('muscles.filter_group')} placeholder={t('common.all')} value={group} onChange={(e) => setGroup(e.target.value)}
          options={groups.map((g) => ({ value: g.id, label: g.display_name }))} />
        {filtered && <Button variant="ghost" onClick={clear}>{t('common.clear_filters')}</Button>}
      </div>
      {!list.length ? (
        group && !qText.trim()
          ? <EmptyState text={t('muscles.group_empty')} action={<Button onClick={clear}>{t('muscles.group_empty_action')}</Button>} />
          : <EmptyState icon="search" text={t('muscles.empty_title')} action={<Button onClick={clear}>{t('muscles.empty_action')}</Button>} />
      ) : (
        <>
          <p className="count">{list.length !== data.muscles.length ? t('common.showing_filtered', { n: list.length, total: data.muscles.length }) : tn('common.rows_count', list.length)}</p>
          <div className="tbl-wrap">
            <table className="tbl" aria-label={t('muscles.title')}>
              <thead>
                <tr>
                  <th scope="col">{t('muscles.col_name')}</th>
                  <th scope="col">{t('muscles.col_group')}</th>
                  <th scope="col">{t('muscles.col_location')}</th>
                  <th scope="col" className="num th-num">{t('muscles.col_exercises')}</th>
                  <th scope="col">{t('muscles.col_mesh_id')}</th>
                </tr>
              </thead>
              {sections.map(({ group: g, muscles }) => (
                <tbody key={g.id}>
                  <tr className="grp"><th scope="rowgroup" colSpan={5}>{g.display_name}</th></tr>
                  {muscles.map((m) => {
                    const s = data.summary[m.id];
                    return (
                      <tr key={m.id}>
                        <th scope="row"><AppLink className="lnk" href={`/muscles/${m.id}`}>{m.display_name}</AppLink><div className="cap">{m.common_name}</div></th>
                        <td>{groupName.get(m.group) ?? m.group}</td>
                        <td className="wrap">{m.location}</td>
                        <td className="num">
                          {s?.exercises
                            ? <AppLink className="lnk" href={`/exercises?muscle=${encodeURIComponent(m.id)}`} aria-label={tn('muscles.exercises_link', s.exercises, { name: m.display_name })}>{s.exercises}</AppLink>
                            : 0}
                        </td>
                        <td className="mono cap">{meshesOf(m.id).join(', ')}</td>
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </div>
        </>
      )}
    </>
  );
}
