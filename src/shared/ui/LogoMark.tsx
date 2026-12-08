/* The workoutIQ mark, "Rep W" (../fitzone-design/brand/workoutiq-mark.svg): a rounded w with a dot above its centre
   peak, on the brand's 100-unit grid (w stroke 13.5, dot r 9). Same geometry and draw order as the brand file; only
   the paint differs.
   Inside product screens it is single-colour `currentColor` (ink, --text via .lmk): blue stays reserved for each
   screen's one primary action. `spark` paints the dot --accent, only for standalone uses (none in the app today).
   Decorative by default (aria-hidden) because it sits next to the "workoutIQ" text; pass `label` when it stands
   alone. Below 20 px use the favicon file (src/app/icon.svg), which is a simplified drawing. */
interface Props { spark?: boolean; label?: string; className?: string }

export function LogoMark({ spark = false, label, className }: Props) {
  return (
    <svg className={['lmk', spark ? 'lmk-spark' : '', className ?? ''].filter(Boolean).join(' ')} viewBox="0 0 100 100"
      focusable="false" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <polyline points="15,40 32,77 50,48 68,77 85,40" fill="none" stroke="currentColor" strokeWidth="13.5"
        strokeLinecap="round" strokeLinejoin="round" />
      <circle className="lmk-dot" cx="50" cy="25" r="9" fill="currentColor" />
    </svg>
  );
}
