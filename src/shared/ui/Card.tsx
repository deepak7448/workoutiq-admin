/* Card (a group that needs a container; never a card inside a card) and the KPI stat tile.
   Card structure as the GCC dashboards (user 2026-12-24): a head (optional icon tile, title, a muted lead line, actions
   and an optional square "open" link on the right), a divider line under the head, then the content. Every card
   heading uses CardTitle, so card titles look the same on every screen; hand-built cards (section.card > CardTitle)
   get the same divider from styles/surfaces.css. */
import { forwardRef, type ReactNode } from 'react';
import { t } from '@/shared/copy';
import { AppLink } from '@/shared/store/navGuard';
import { Icon, IconTile, type IconName, type Tone } from './Icon';

interface CardTitleProps { id?: string; level?: 2 | 3; tabIndex?: number; className?: string; children: ReactNode }

export const CardTitle = forwardRef<HTMLHeadingElement, CardTitleProps>(function CardTitle(
  { id, level = 2, tabIndex, className, children }, ref,
) {
  const H = level === 2 ? 'h2' : 'h3';
  return <H ref={ref} id={id} tabIndex={tabIndex} className={['card-title', className ?? ''].filter(Boolean).join(' ')}>{children}</H>;
});

/** The small square ↗ link at a card's top right that opens the full page (its name says where it goes). */
function CardOpenLink({ href, label }: { href: string; label: string }) {
  return (
    <AppLink href={href} className="icon-btn card-open" aria-label={label} title={label}>
      <Icon name="arrow_up_right" />
    </AppLink>
  );
}

export function Card({ title, titleLevel = 2, titleId, icon, tone, lead, actions, openHref, openLabel, children, className, labelledBy }: {
  title?: string; titleLevel?: 2 | 3; titleId?: string; actions?: ReactNode; children: ReactNode; className?: string;
  /** A tinted icon before the title and a lead line under it (dashboard cards, user mockup 2026-12-24). */
  icon?: IconName; tone?: Tone; lead?: string;
  /** The full page this card summarises: a ↗ link named `openLabel` (default "Open {title}"). */
  openHref?: string; openLabel?: string;
  /** aria-labelledby for the section; defaults to the title's id when one is given. */
  labelledBy?: string;
}) {
  const open = openHref && <CardOpenLink href={openHref} label={openLabel ?? t('common.open_card', { title: title ?? '' })} />;
  return (
    <section className={['card', className ?? ''].filter(Boolean).join(' ')} aria-labelledby={labelledBy ?? titleId}>
      {(title || actions || open) && (
        <div className="card-head">
          <div className="card-head-l">
            {icon && <IconTile name={icon} tone={tone} />}
            <div>
              {title && <CardTitle id={titleId} level={titleLevel}>{title}</CardTitle>}
              {lead && <p className="card-lead">{lead}</p>}
            </div>
          </div>
          {(actions || open) && <div className="card-acts">{actions}{open}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** A KPI: its icon in a tinted square, the number and label beside it, an optional note (the week) under them. */
export function StatTile({ icon, tone, value, label, note }: { icon: IconName; tone?: Tone; value: string; label: string; note?: string }) {
  return (
    <div className="card tile">
      <IconTile name={icon} tone={tone} />
      <div className="tile-text">
        <span className="big">{value}</span>
        <span>{label}</span>
        {note && <span className="cap">{note}</span>}
      </div>
    </div>
  );
}
