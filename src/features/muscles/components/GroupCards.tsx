'use client';
/* Muscle groups, quick access (Muscles tab, above the table): one card per group with its muscle count. Clicking a
   card sets the table's Group filter (pressed); clicking it again shows all muscles. The row wraps, so every group is
   always shown. Manage groups opens the Muscle groups tab. Each card shows its group's own icon and tone. */
import { t, tn } from '@/shared/copy';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { MuscleGroupTile } from '@/shared/ui/MuscleGroupIcon';
import { useOverview } from '../lib/overview';


interface Props {
  /** The table's Group filter ('' = all). */
  selected: string;
  onSelect: (id: string) => void;
  onManage: () => void;
}

export function GroupCards({ selected, onSelect, onManage }: Props) {
  const q = useOverview();
  // the summary tiles above show the loading and error states for the overview
  if (!q.data) return null;
  return (
    <Card title={t('muscles.groups_title')} titleId="mgroup-cards-h" icon="layers" tone="violet" lead={t('muscles.group_cards_lead')}
      actions={<Button variant="ghost" size="sm" icon="arrow_forward" onClick={onManage}>{t('muscles.manage_groups')}</Button>}>
      <ul className="grp-cards">
        {q.data.groups.map((g) => (
          <li key={g.id}>
            <button type="button" className="grp-card" aria-pressed={g.id === selected} onClick={() => onSelect(g.id === selected ? '' : g.id)}>
              <MuscleGroupTile id={g.id} />
              <span className="grp-card-text">
                <span className="grp-card-name">{g.display_name}</span>
                <span className="cap">{tn('muscles.group_card_count', g.muscles)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
