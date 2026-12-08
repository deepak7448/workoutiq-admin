'use client';
/* Per-record page titles (WCAG 2.4.2). A detail route's metadata can only name its area ("Exercises"); once the
   record has loaded, the page header sets "Edit Flat bench press · Exercises · workoutIQ Admin". The previous title is
   put back when the page goes. Renders nothing. */
import { useEffect } from 'react';
import { t } from '@/shared/copy';

export function documentTitle(parts: string[]): string {
  return [...parts.filter(Boolean), t('common.app_name')].join(' · ');
}

export function DocumentTitle({ parts }: { parts: string[] }) {
  const title = documentTitle(parts);
  useEffect(() => {
    const before = document.title;
    document.title = title;
    return () => { document.title = before; };
  }, [title]);
  return null;
}
