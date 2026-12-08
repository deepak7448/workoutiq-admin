/* Free / Premium tag of a program (icon + word, never colour alone). */
import { t } from '@/shared/copy';
import { Tag } from '@/shared/ui/Tag';
import type { Access } from '@/shared/types/data';

export function AccessTag({ access }: { access: Access }) {
  return access === 'premium'
    ? <Tag icon="workspace_premium" tone="strong">{t('programs.access_premium')}</Tag>
    : <Tag>{t('programs.access_free')}</Tag>;
}
