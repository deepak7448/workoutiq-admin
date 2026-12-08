/* Card (a group that needs a container; never a card inside a card) and the KPI stat tile.
   Every card heading uses CardTitle (prototype size: --fs-h2 for a top-level card, --fs-body for a card nested under
   a section heading), so card titles look the same on every screen. */
import { forwardRef, type ReactNode } from 'react';

interface CardTitleProps { id?: string; level?: 2 | 3; tabIndex?: number; className?: string; children: ReactNode }

export const CardTitle = forwardRef<HTMLHeadingElement, CardTitleProps>(function CardTitle(
  { id, level = 2, tabIndex, className, children }, ref,
) {
  const H = level === 2 ? 'h2' : 'h3';
  const cls = ['card-title', level === 3 ? 'sub' : '', className ?? ''].filter(Boolean).join(' ');
  return <H ref={ref} id={id} tabIndex={tabIndex} className={cls}>{children}</H>;
});

export function Card({ title, titleLevel = 2, titleId, actions, children, className, labelledBy }: {
  title?: string; titleLevel?: 2 | 3; titleId?: string; actions?: ReactNode; children: ReactNode; className?: string;
  /** aria-labelledby for the section; defaults to the title's id when one is given. */
  labelledBy?: string;
}) {
  return (
    <section className={['card', className ?? ''].filter(Boolean).join(' ')} aria-labelledby={labelledBy ?? titleId}>
      {(title || actions) && (
        <div className="card-head">
          {title && <CardTitle id={titleId} level={titleLevel}>{title}</CardTitle>}
          {actions && <div className="row-x">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatTile({ value, label, note, tag }: { value: number | string; label: string; note?: string; tag?: ReactNode }) {
  return (
    <div className="card tile">
      <span className="big">{value}</span>
      <span>{label}</span>
      {note && <span className="cap">{note}</span>}
      {tag}
    </div>
  );
}
