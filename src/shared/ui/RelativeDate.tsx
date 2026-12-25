/* A date shown as "3 weeks ago" (easy to scan in a list), with the full date in the tooltip and in what a screen
   reader reads ("3 weeks ago, 3 Dec 2026"): the relative form alone loses the day. */
import { fmtAgo, fmtDate } from '@/shared/lib/format';

export function RelativeDate({ value }: { value: string }) {
  const full = fmtDate(value);
  return (
    <time dateTime={value} title={full}>
      {fmtAgo(value)}<span className="sr-only">, {full}</span>
    </time>
  );
}
