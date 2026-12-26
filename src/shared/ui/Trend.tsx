/* A change against the previous period (dashboard, user mockup 2026-12-25): an arrow and the signed percentage, so
   the direction never rests on colour alone (green up, red down), and what it is compared with under it. */
import { fmtChange } from '@/shared/lib/format';
import { Icon } from './Icon';

export function Trend({ pct, note }: { pct: number; note: string }) {
  const dir = pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat';
  return (
    <span className={`trend trend-${dir}`}>
      <span className="trend-pct">
        {dir !== 'flat' && <Icon name={dir === 'up' ? 'arrow_upward' : 'arrow_downward'} size="sm" />}
        {fmtChange(pct)}
      </span>
      <span className="trend-note">{note}</span>
    </span>
  );
}
