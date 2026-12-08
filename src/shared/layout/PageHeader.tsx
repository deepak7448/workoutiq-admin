/* Page header: breadcrumbs (on detail screens; the parent crumb carries a back arrow, the frame's Back), the page
   title (h1, the route-change focus target) with its tags on the same line, an optional lead line, and the actions
   on the right: at most ONE primary (accent) action per view. Detail pages (with crumbs) also name the record in the
   browser title. */
import type { ReactNode } from 'react';
import { t } from '@/shared/copy';
import { Breadcrumbs, type Crumb } from './Breadcrumbs';
import { DocumentTitle } from './DocumentTitle';

export function PageHeader({ title, crumbs, lead, tags, actions }: { title: string; crumbs?: Crumb[]; lead?: ReactNode; tags?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="ph">
      {crumbs && crumbs.length > 1 && <DocumentTitle parts={[title, crumbs[0].label]} />}
      <div className="ph-l">
        {crumbs && crumbs.length > 0 && <Breadcrumbs items={crumbs} label={t('shell.breadcrumb_label')} />}
        <div className="ph-title">
          <h1 className="title" tabIndex={-1} data-page-title>{title}</h1>
          {tags}
        </div>
        {lead && <p className="lead">{lead}</p>}
      </div>
      {actions && <div className="ph-r">{actions}</div>}
    </header>
  );
}
