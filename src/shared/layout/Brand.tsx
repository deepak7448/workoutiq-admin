/* The workoutIQ brand block, in the nav and on the sign-in card (user pictures 2026-12-24): the mark in a --card tile,
   the wordmark with "IQ" in --accent-text, and "Admin console" under it. One accessible text: the mark is
   aria-hidden next to the words, and in the collapsed nav rail the words are visually hidden, not removed. Never
   uppercase the wordmark: the brand is spelled "workoutIQ". */
import { t } from '@/shared/copy';
import { LogoMark } from '@/shared/ui/LogoMark';

/** "workout" + "IQ" in the accent, as the phone's wordmarkSpan; read as one word. */
function wordmark(name: string) {
  const iq = name.lastIndexOf('IQ');
  return iq < 0 ? name : <>{name.slice(0, iq)}<span className="iq">{name.slice(iq)}</span></>;
}

/** The wordmark alone (the loading screen). */
export function Wordmark() {
  return <span className="brand-name">{wordmark(t('shell.brand_name'))}</span>;
}

export function Brand() {
  return (
    <div className="brand">
      <span className="brand-tile"><LogoMark /></span>
      <span className="brand-text">
        <Wordmark />
        <small>{t('shell.console_name')}</small>
      </span>
    </div>
  );
}
