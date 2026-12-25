'use client';
/* The sticky Save bar at the foot of a form: "Unsaved changes" once the form differs from what is saved, the status
   line (busy / slow), Cancel and the form's one primary action. The content area has scroll-padding-bottom so a
   focused field never sits under it. */
import type { ReactNode } from 'react';
import { t } from '@/shared/copy';
import { Icon } from './Icon';

export function SaveBar({ status, start, dirty, children }: { status?: ReactNode; start?: ReactNode; dirty?: boolean; children: ReactNode }) {
  return (
    <div className="save-bar">
      {start}
      {dirty && <span className="save-hint"><Icon name="edit" size="sm" />{t('common.unsaved_changes')}</span>}
      {status}
      <span className="sp" />
      {children}
    </div>
  );
}
