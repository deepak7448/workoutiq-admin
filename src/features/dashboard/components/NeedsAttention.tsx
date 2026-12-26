'use client';
/* Needs attention: one row per kind of open work (missing media, drafts, unresolved reports) with a Review link to
   the page that fixes it. Rows come from attentionRows (none at 0, none the role can't open). */
import { t, tn } from '@/shared/copy';
import { AppLink } from '@/shared/store/navGuard';
import { classes } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Icon, IconTile } from '@/shared/ui/Icon';
import { EmptyState } from '@/shared/ui/States';
import { Tag } from '@/shared/ui/Tag';
import type { AttentionRow } from '../lib/dashboard';

/** The card's title id: the Pending tasks tile links here. */
export const ATTENTION_ID = 'needs-attention';

export function NeedsAttention({ rows }: { rows: AttentionRow[] }) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return (
    <Card
      className="attention"
      title={t('dashboard.attention_title')}
      titleId={ATTENTION_ID}
      icon="warning"
      tone="gold"
      lead={t('dashboard.attention_lead')}
      actions={total > 0 && <Tag tone="warn">{tn('dashboard.attention_count', total)}</Tag>}
    >
      {rows.length ? (
        <ul className="attn-list">
          {rows.map((row) => {
            const text = tn(row.text, row.count);
            return (
              <li key={row.id}>
                <IconTile name={row.icon} tone={row.tone} />
                <span className="attn-text"><b>{text}</b><span>{t(row.note)}</span></span>
                <AppLink href={row.href} className={classes('secondary', 'sm')} aria-label={t('dashboard.attention_review_sr', { item: text })}>
                  {t('dashboard.attention_review')}<Icon name="chevron_right" size="sm" />
                </AppLink>
              </li>
            );
          })}
        </ul>
      ) : <EmptyState icon="task_alt" text={t('dashboard.attention_empty')} />}
    </Card>
  );
}
