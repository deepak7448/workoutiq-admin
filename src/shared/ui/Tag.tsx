/* Tags: non-interactive status (icon + text, never colour alone). Server component friendly. */
import { t } from '@/shared/copy';
import type { ContentStatus } from '@/shared/types/admin';
import { Icon, type IconName } from './Icon';

/** accent / violet / gold / green / red: a category tint (the dashboard's change kinds, plans, staff roles, muscle
    groups), not a status. */
export type TagTone = 'neutral' | 'ok' | 'bad' | 'warn' | 'strong' | 'accent' | 'violet' | 'gold' | 'green' | 'red';
const TINTS: ReadonlySet<TagTone> = new Set(['accent', 'violet', 'gold', 'green', 'red']);

export function Tag({ children, icon, tone = 'neutral', fill }: { children: string; icon?: IconName; tone?: TagTone; fill?: boolean }) {
  const cls = tone === 'neutral' ? 'tag' : TINTS.has(tone) ? `tag tag-tint tone-${tone}` : `tag tag-${tone}`;
  return <span className={cls}>{icon && <Icon name={icon} fill={fill} />}<span>{children}</span></span>;
}

/** "Sample data": shown only when the server marks the numbers as sample (`sample: true` on the dashboard and subscriptions). */
export function SampleTag() {
  return (
    <span className="tag tag-sample">
      <Icon name="science" />
      <span aria-hidden="true">{t('common.sample_tag')}</span>
      <span className="sr-only">{t('common.sample_tag_sr')}</span>
    </span>
  );
}

/** "Placeholder" on anything that is not final (phase-2 screens). */
export function PlaceholderTag() {
  return <Tag icon="construction">{t('common.placeholder_tag')}</Tag>;
}

export function StatusTag({ status }: { status: ContentStatus }) {
  return status === 'draft'
    ? <Tag icon="edit_note">{t('common.draft_tag')}</Tag>
    : <Tag icon="check_circle" tone="ok">{t('common.published_tag')}</Tag>;
}
