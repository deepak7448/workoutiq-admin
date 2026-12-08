/* A planned screen (phase 2): the real title and breadcrumbs, a Placeholder tag and one line saying it's coming.
   No fake controls. Phase-2 agents replace the page's body with the feature (FEATURES.md). */
import { t } from '@/shared/copy';
import { PlaceholderTag } from '@/shared/ui/Tag';
import { PlaceholderPlate } from '@/shared/ui/States';
import type { Crumb } from './Breadcrumbs';
import { PageHeader } from './PageHeader';

export function PlaceholderScreen({ title, crumbs }: { title: string; crumbs?: Crumb[] }) {
  return (
    <div className="screen">
      <PageHeader title={title} crumbs={crumbs} tags={<PlaceholderTag />} />
      <PlaceholderPlate icon="construction" title={t('common.placeholder_tag')}>
        <p className="muted">{t('placeholder.body')}</p>
      </PlaceholderPlate>
    </div>
  );
}
