/* An empty cell: a dash for sighted users, "None" for screen readers. */
import { t } from '@/shared/copy';

export function None() {
  return <><span aria-hidden="true" className="muted">—</span><span className="sr-only">{t('common.none')}</span></>;
}
