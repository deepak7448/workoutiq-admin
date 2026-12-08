/* The workoutIQ mark + wordmark with the small "Admin" suffix (prototype .brand: the inline mark, the display face and
   a caption-size suffix). One accessible name, "workoutIQ Admin": the mark is aria-hidden next to the text, and in the
   collapsed nav rail (1024 px) the text is visually hidden, not removed. Never uppercase the wordmark: the brand is
   spelled "workoutIQ". */
import { t } from '@/shared/copy';
import { LogoMark } from '@/shared/ui/LogoMark';

export function Brand() {
  return (
    <div className="brand">
      <LogoMark />
      <span>{t('shell.brand_name')}</span>
      <small>{t('shell.brand_suffix')}</small>
    </div>
  );
}
