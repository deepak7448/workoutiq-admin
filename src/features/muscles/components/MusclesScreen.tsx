'use client';
/* Muscles & groups (prototype 4 + 4b, user mockup 2026-12-25): a lead line, Create muscle group for roles that can
   create, four summary tiles (muscles, groups, exercises linked, mapping coverage), and two tabs: Muscles (group
   cards that set the table's Group filter, then the muscle table) and Muscle groups (rename / delete an empty custom
   group). The tiles and cards share one overview load, re-read after any change. Muscles are never deleted. */
import { useState } from 'react';
import { t } from '@/shared/copy';
import type { AdminApi } from '@/shared/lib/api';
import { useQuery } from '@/shared/lib/api/query';
import { PageHeader } from '@/shared/layout/PageHeader';
import type { MuscleGroup } from '@/shared/types/admin';
import { Button } from '@/shared/ui/Button';
import { SummaryTiles } from '@/shared/ui/SummaryTiles';
import { TabPanel, Tabs, type TabItem } from '@/shared/ui/Tabs';
import { LoadState } from '@/shared/ui/States';
import { NoCreateNote, useCan } from '@/features/auth/components/Can';
import { loadOverview, OVERVIEW_NAME, OVERVIEW_TILES } from '../lib/overview';
import { GroupCards } from './GroupCards';
import { GroupDialog } from './GroupDialog';
import { GroupsCard } from './GroupsCard';
import { MuscleTable } from './MuscleTable';

type Section = 'muscles' | 'groups';
const SECTIONS: TabItem[] = [
  { value: 'muscles', label: t('muscles.tab_muscles'), icon: 'accessibility_new' },
  { value: 'groups', label: t('muscles.groups_title'), icon: 'layers' },
];

// Each table tab reads its own data from the server when it opens (fresh on every switch).
const loadTableMeta = async (api: AdminApi, signal: AbortSignal) => {
  const [groups, summary] = await Promise.all([api.muscles.groups({ signal }), api.muscles.summary({ signal })]);
  return { groups, summary };
};
const loadGroups = (api: AdminApi, signal: AbortSignal) => api.muscles.groups({ signal });

export function MusclesScreen() {
  const canCreate = useCan('muscles', 'create');
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<MuscleGroup | null>(null);
  const [section, setSection] = useState<Section>('muscles');
  // the dialog checks names against the groups, read only while it is open
  const groups = useQuery(canCreate && open ? 'muscles:groups' : null, loadGroups);
  const switchTo = (v: string) => { setSection(v as Section); setCreated(null); };
  return (
    <div className="screen">
      <PageHeader title={t('muscles.title')} lead={t('muscles.lead')}
        actions={canCreate ? <Button variant="primary" icon="add" onClick={() => setOpen(true)}>{t('muscles.add_group')}</Button> : <NoCreateNote area="muscles" />} />
      <SummaryTiles name={OVERVIEW_NAME} load={loadOverview} tiles={OVERVIEW_TILES} />
      <Tabs label={t('muscles.title')} tabs={SECTIONS} value={section} onChange={switchTo} idPrefix="msec" />
      <TabPanel idPrefix="msec" value={section}>
        {section === 'muscles' && <MusclesTab key={created?.id ?? ''} initialGroup={created?.id ?? ''} onManage={() => switchTo('groups')} />}
        {section === 'groups' && <GroupsTab />}
      </TabPanel>
      {canCreate && (
        <GroupDialog open={open && groups.data !== undefined} groups={groups.data ?? []} onClose={() => setOpen(false)}
          onSaved={(g) => { setOpen(false); setSection('muscles'); setCreated(g); }} />
      )}
    </div>
  );
}

// initialGroup: a group just created starts selected in the filter (the prototype shows the new, empty group)
function MusclesTab({ initialGroup, onManage }: { initialGroup: string; onManage: () => void }) {
  const [group, setGroup] = useState(initialGroup);
  const q = useQuery('muscles:table-meta', loadTableMeta, { fresh: true });
  return (
    <div className="mus-tab">
      <GroupCards selected={group} onSelect={setGroup} onManage={onManage} />
      <LoadState q={q} area="muscles">{(d) => <MuscleTable groups={d.groups} summary={d.summary} group={group} onGroup={setGroup} />}</LoadState>
    </div>
  );
}

function GroupsTab() {
  const q = useQuery('muscles:groups', loadGroups, { fresh: true });
  return <LoadState q={q} area="muscles">{(groups) => <GroupsCard groups={groups} />}</LoadState>;
}
