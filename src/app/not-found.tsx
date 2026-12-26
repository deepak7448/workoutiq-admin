import type { Metadata } from 'next';
import Link from 'next/link';
import { t } from '@/shared/copy';
import { GoBackButton } from '@/shared/layout/GoBackButton';
import { Icon } from '@/shared/ui/Icon';

export const metadata: Metadata = { title: t('not_found.title') };

/* A page with "404" on it and a magnifier: the picture in the badge (user's 404 design, 2026-12-25). */
function NotFoundArt() {
  return (
    <svg className="nf-art" viewBox="0 0 72 72" aria-hidden="true" focusable="false">
      <path className="nf-doc" d="M24 10h18l10 10v30a3 3 0 0 1-3 3H28" />
      <path className="nf-doc" d="M24 32V13a3 3 0 0 1 3-3" />
      <path className="nf-fold" d="M42 10v8a2 2 0 0 0 2 2h8" />
      <text className="nf-num" x="38" y="40" textAnchor="middle">404</text>
      <circle className="nf-mark" cx="20" cy="46" r="8" />
      <path className="nf-mark" d="M14.5 51.5 9 57M58 9l-2 5M64 14l-5 2M61 6l-3 6" />
    </svg>
  );
}

/* Any unknown address. Rendered outside the signed-in shell, so it never reveals data. */
export default function NotFound() {
  return (
    <main className="signed-out" id="main">
      <section className="err-page" aria-labelledby="nf-h">
        <span className="nf-badge"><NotFoundArt /></span>
        <h1 id="nf-h" className="title" tabIndex={-1} data-page-title>{t('not_found.title')}</h1>
        <p>{t('not_found.body')}</p>
        <div className="row-x">
          <Link href="/dashboard" className="btn btn-primary"><Icon name="grid_view" />{t('not_found.action')}</Link>
          <GoBackButton label={t('not_found.back')} />
        </div>
      </section>
    </main>
  );
}
