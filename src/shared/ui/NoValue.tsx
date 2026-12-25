import { t } from '@/shared/copy';

/** An empty value in a table or read-only field: a muted "—", read out as "None". */
export function NoValue() {
  return <span className="muted"><span aria-hidden="true">—</span><span className="sr-only">{t('common.none')}</span></span>;
}
