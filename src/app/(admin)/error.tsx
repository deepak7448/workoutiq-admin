'use client';
/* A render error inside the admin: say so plainly, offer Try again (re-render the segment) and the Dashboard.
   Centred, per the user's error-screen design (2026-12-25). The error itself is not shown or logged here: it may
   hold personal data. */
import { t } from '@/shared/copy';
import { PublishTrail } from '@/shared/layout/PageTrail';
import { Button } from '@/shared/ui/Button';
import { LinkButton } from '@/shared/ui/LinkButton';
import { Icon } from '@/shared/ui/Icon';

export default function SegmentError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="screen">
      <PublishTrail items={[{ label: t('error_page.title') }]} />
      <section className="err-page" data-reason="server" aria-labelledby="err-page-h">
        <span className="err-badge" aria-hidden="true"><Icon name="error" /></span>
        <h1 id="err-page-h" className="title" tabIndex={-1} data-page-title>{t('error_page.title')}</h1>
        <p>{t('error_page.body')}</p>
        <div className="row-x">
          <Button variant="primary" icon="refresh" onClick={reset}>{t('error_page.retry')}</Button>
          <LinkButton href="/dashboard" icon="space_dashboard">{t('access.go_dashboard')}</LinkButton>
        </div>
      </section>
    </div>
  );
}
