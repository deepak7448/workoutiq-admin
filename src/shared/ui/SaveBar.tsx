'use client';
/* The sticky Save bar at the foot of a form: "Unsaved changes" once the form differs from what is saved, the status
   line (busy / slow), Cancel and the form's one primary action. The content area has scroll-padding-bottom so a
   focused field never sits under it. `inline`: a plain footer at the end of the form instead (the program editor,
   user mockup 2026-12-26: its long routine tables must never sit under the bar). */
import type { ReactNode } from 'react';
import { t } from '@/shared/copy';
import { Icon } from './Icon';

export function SaveBar({ status, start, dirty, inline, children }: { status?: ReactNode; start?: ReactNode; dirty?: boolean; inline?: boolean; children: ReactNode }) {
  return (
    <div className={inline ? 'save-bar inline' : 'save-bar'}>
      {start}
      {dirty && <span className="save-hint"><Icon name="edit" size="sm" />{t('common.unsaved_changes')}</span>}
      {status}
      <span className="sp" />
      {children}
    </div>
  );
}
