import type { Metadata } from 'next';
import Link from 'next/link';
import { t } from '@/shared/copy';
import { Icon } from '@/shared/ui/Icon';

export const metadata: Metadata = { title: t('not_found.title') };

/* Any unknown address. Rendered outside the signed-in shell, so it never reveals data. */
export default function NotFound() {
  return (
    <main className="signed-out" id="main">
      <div className="signin stack">
        <h1 className="title" tabIndex={-1} data-page-title>{t('not_found.title')}</h1>
        <p className="muted">{t('not_found.body')}</p>
        <div><Link href="/dashboard" className="btn btn-secondary"><Icon name="space_dashboard" />{t('not_found.action')}</Link></div>
      </div>
    </main>
  );
}
