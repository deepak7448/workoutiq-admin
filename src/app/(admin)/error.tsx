'use client';
/* A render error inside the admin: say so plainly, offer Try again (re-render the segment) and the Dashboard.
   The error itself is not shown or logged here: it may hold personal data. */
import { t } from '@/shared/copy';
import { PageHeader } from '@/shared/layout/PageHeader';
import { Button } from '@/shared/ui/Button';
import { LinkButton } from '@/shared/ui/LinkButton';
import { Icon } from '@/shared/ui/Icon';

export default function SegmentError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="screen">
      <PageHeader title={t('error_page.title')} />
      <section className="st-err" data-reason="server">
        <p><Icon name="error" /><span>{t('error_page.body')}</span></p>
        <div className="row-x">
          <Button icon="refresh" onClick={reset}>{t('error_page.retry')}</Button>
          <LinkButton href="/dashboard" variant="quiet" icon="space_dashboard">{t('access.go_dashboard')}</LinkButton>
        </div>
      </section>
    </div>
  );
}
