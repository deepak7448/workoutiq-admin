'use client';
/* "Muscle overview" beside the edit form (user mockup 2026-12-26): exercises that map the muscle, its group (in the
   group's own colour, as on the group cards), its mesh IDs, a link to the 3D body and a preview with the muscle
   selected and its related muscles highlighted, framed straight on with its body region. */
import { useMemo } from 'react';
import { t } from '@/shared/copy';
import { AnatomyPreview } from '@/shared/anatomy/AnatomyPreview';
import { useThemeOnScreen } from '@/shared/hooks/useThemeOnScreen';
import { AppLink } from '@/shared/store/navGuard';
import { Card } from '@/shared/ui/Card';
import { Icon } from '@/shared/ui/Icon';
import { KeyValueTable } from '@/shared/ui/KeyValueTable';
import { groupTone } from '@/shared/ui/MuscleGroupIcon';
import { Tag } from '@/shared/ui/Tag';

interface Props {
  id: string;
  group: { id: string; name: string };
  meshes: string[];
  exercises: number;
  /** The form's related muscles, so the preview follows edits before they're saved. */
  related: string[];
}

export function MuscleOverviewCard({ id, group, meshes, exercises, related }: Props) {
  const highlight = useMemo(() => ({ ids: [id], related }), [id, related]);
  // the viewer reads the stage colour once, and this page's stage is light in the light theme: start it again on a
  // theme change
  const theme = useThemeOnScreen();
  return (
    <Card className="mu-card mu-overview" icon="fitness_center" tone="accent" title={t('muscles.sections.overview')} titleId="mu-sec-overview">
      <KeyValueTable label={t('muscles.sections.overview')} rows={[
        { id: 'exercises', label: t('muscles.col_exercises'), value: <strong>{exercises}</strong> },
        { id: 'group', label: t('muscles.col_group'), value: <Tag tone={groupTone(group.id)}>{group.name}</Tag> },
        { id: 'mesh', label: t('muscles.col_mesh_id'), value: <span className="mono">{meshes.length ? meshes.join(', ') : t('common.mesh_none')}</span> },
        {
          id: 'body', label: t('nav.anatomy'),
          value: <AppLink className="lnk" href={`/anatomy?muscle=${encodeURIComponent(id)}`}>{t('muscles.open_in_3d')}<Icon name="open_in_new" size="sm" /></AppLink>,
        },
      ]} />
      <div className="pv-light">
        <AnatomyPreview key={theme} highlight={highlight} focus={id} />
      </div>
    </Card>
  );
}
