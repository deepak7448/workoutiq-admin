'use client';
/* Recent changes (only with audit.view): the three latest changes, each as what changed (bold) and "by {who} •
   {when}", and a View all link to All changes. Opening a user's page is logged for privacy but changes nothing:
   those rows are left out. */
import { useMemo } from 'react';
import { t } from '@/shared/copy';
import type { AuditRow } from '@/shared/lib/api/types';
import { fmtWhen } from '@/shared/lib/format';
import { AppLink } from '@/shared/store/navGuard';
import { Card } from '@/shared/ui/Card';
import { FeedList } from '@/shared/ui/FeedList';
import { Icon, type Tone } from '@/shared/ui/Icon';
import { EmptyState } from '@/shared/ui/States';
import { actionSentence, auditKind, auditWho, type AuditKind } from '../lib/audit';

/** Rows shown here (user mockup 2026-12-25); All changes has the rest. */
const RECENT_SHOWN = 3;
const VIEW_ONLY = 'user.view';
const KIND_TONE: Record<AuditKind, Tone> = { staff: 'accent', user: 'neutral', config: 'violet', content: 'accent', report: 'gold', anatomy: 'violet' };

const sentenceCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function RecentChanges({ recent }: { recent: AuditRow[] }) {
  const feed = useMemo(() => recent.filter((e) => e.action !== VIEW_ONLY).slice(0, RECENT_SHOWN).map((e) => {
    const { kind, icon } = auditKind(e);
    const text = <><b>{sentenceCase(actionSentence(e))}</b><span className="feed-sub">{t('dashboard.recent_by', { who: auditWho(e), when: fmtWhen(e.when) })}</span></>;
    return { id: e.id, icon, tone: KIND_TONE[kind], text };
  }), [recent]);
  return (
    <Card
      className="recent"
      title={t('dashboard.recent_changes_title')}
      titleId="recent-changes"
      icon="history"
      lead={t('dashboard.recent_changes_lead')}
      actions={<AppLink href="/dashboard/audit" className="lnk card-link">{t('dashboard.recent_changes_view_all')}<Icon name="arrow_forward" size="sm" /></AppLink>}
    >
      {feed.length ? <FeedList items={feed} label={t('dashboard.recent_changes_title')} /> : <EmptyState icon="history" text={t('dashboard.recent_changes_empty')} />}
    </Card>
  );
}
