/* Shown in place of the content when a role opens an area it can't view (the URL stays; the nav doesn't list it).
   Matches the prototype's "No access" frame: one card with the blocked icon, the title inside it, the line and the
   way out. The title is the page's h1 (the route-change focus target). */
import { t, tk } from '@/shared/copy';
import { LinkButton } from '@/shared/ui/LinkButton';
import { Icon } from '@/shared/ui/Icon';
import type { Area } from '@/shared/types/data';

export function AccessDenied({ area }: { area: Area }) {
  return (
    <div className="screen">
      <section className="empty denied" aria-labelledby="denied-t" data-reason="denied">
        <Icon name="block" size="lg" />
        <h1 className="title" id="denied-t" tabIndex={-1} data-page-title>{t('access.denied_title')}</h1>
        <p>{t('access.denied', { area: tk(`nav.${area}`) })}</p>
        <LinkButton href="/dashboard" icon="space_dashboard">{t('access.go_dashboard')}</LinkButton>
      </section>
    </div>
  );
}
