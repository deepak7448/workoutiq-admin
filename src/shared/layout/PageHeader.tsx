/* Page header: the page title (h1, the route-change focus target) with its tags on the same line, an optional lead
   line, and the actions on the right: at most ONE primary (accent) action per view. The trail (breadcrumbs on detail
   screens, the parent crumb with a back arrow; or just the page name) shows in the top bar, as the GCC dashboards.
   Detail pages (with crumbs) also name the record in the browser title. With `media` (a person's avatar) the header
   is the record's profile card: avatar, name, tags, a muted facts line and the actions, in one box. `back`: a round
   back button before the title (edit pages from a mockup). */
import type { ReactNode } from 'react';
import type { Crumb } from './Breadcrumbs';
import { DocumentTitle } from './DocumentTitle';
import { PublishTrail } from './PageTrail';

export function PageHeader({ title, crumbs, lead, tags, actions, media, back }: { title: string; crumbs?: Crumb[]; lead?: ReactNode; tags?: ReactNode; actions?: ReactNode; media?: ReactNode; back?: ReactNode }) {
  const trail = crumbs && crumbs.length > 1 ? crumbs : [{ label: title }];
  return (
    <header className={media ? 'ph ph-card' : 'ph'}>
      {trail.length > 1 && <DocumentTitle parts={[title, trail[0].label]} />}
      <PublishTrail items={trail} />
      {media}
      {back}
      <div className="ph-l">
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
