import { t } from '@/shared/copy';
import { Skeleton } from '@/shared/ui/States';

/* Route-level fallback while a screen's code loads (data loading is each screen's LoadState). */
export default function Loading() {
  return (
    <div className="screen st-load" role="status" aria-busy="true">
      <p className="muted">{t('common.loading')}…</p>
      <div className="st-load" aria-hidden="true"><Skeleton shape="list" /></div>
    </div>
  );
}
