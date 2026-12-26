/* Card (a group that needs a container; never a card inside a card) and the KPI stat tile.
   Card structure as the GCC dashboards (user 2026-12-24): a head (optional icon tile, title, a muted lead line, actions
   and an optional square "open" link on the right), a divider line under the head, then the content. Every card
   heading uses CardTitle, so card titles look the same on every screen; hand-built cards (section.card > CardTitle)
   get the same divider from styles/surfaces.css. */
import { forwardRef, type ReactNode } from 'react';
import { t } from '@/shared/copy';
import { useCountUp } from '@/shared/hooks/useCountUp';
import { fmtNum } from '@/shared/lib/format';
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

interface HeadProps {
  title?: string; titleLevel?: 2 | 3; titleId?: string; actions?: ReactNode;
  /** A tinted icon before the title and a lead line under it (dashboard cards, user mockup 2026-12-24). */
  icon?: IconName; tone?: Tone; lead?: string;
  /** The lead line's id, for fields that point aria-describedby at it (App config). */
  leadId?: string;
}

/** A card's head row: icon tile, title, lead line and actions. Also heads a TablePanel. */
export function CardHead({ title, titleLevel = 2, titleId, icon, tone, lead, leadId, actions }: HeadProps) {
  return (
    <div className="card-head">
      <div className="card-head-l">
        {icon && <IconTile name={icon} tone={tone} />}
        <div>
          {title && <CardTitle id={titleId} level={titleLevel}>{title}</CardTitle>}
          {lead && <p className="card-lead" id={leadId}>{lead}</p>}
        </div>
      </div>
      {actions && <div className="card-acts">{actions}</div>}
    </div>
  );
}

export function Card({ title, titleLevel, titleId, icon, tone, lead, actions, openHref, openLabel, children, className, labelledBy }: HeadProps & {
  children: ReactNode; className?: string;
  /** The full page this card summarises: a ↗ link named `openLabel` (default "Open {title}"). */
  openHref?: string; openLabel?: string;
  /** aria-labelledby for the section; defaults to the title's id when one is given. */
  labelledBy?: string;
}) {
  const open = openHref && <CardOpenLink href={openHref} label={openLabel ?? t('common.open_card', { title: title ?? '' })} />;
  return (
    <section className={['card', className ?? ''].filter(Boolean).join(' ')} aria-labelledby={labelledBy ?? titleId}>
      {(title || actions || open) && (
        <CardHead title={title} titleLevel={titleLevel} titleId={titleId} icon={icon} tone={tone} lead={lead}
          actions={(actions || open) && <>{actions}{open}</>} />
      )}
      {children}
    </section>
  );
}

/** A number that counts up to its value (useCountUp). The real number is always there (assistive tech and the
    width: no layout shift); while counting it is see-through and the counting copy sits over it, hidden from
    assistive tech. `unit` follows the number ("%"). */
export function CountUp({ value, unit = '', className }: { value: number; unit?: string; className?: string }) {
  const shown = useCountUp(value);
  const counting = shown !== value;
  return (
    <span className={`count-up ${className ?? ''}`} data-counting={counting || undefined}>
      <span className="count-final">{fmtNum(value)}{unit}</span>
      {counting && <span className="count-run" aria-hidden="true">{fmtNum(shown)}{unit}</span>}
    </span>
  );
}

/** A KPI: its icon in a tinted square, the label and number beside it, an optional trend under them. With `href`
    the whole tile is a link to that page, with a › at its end. `inset`: a tile inside a card (a bordered box, not a
    second card). The label sits above the number on every tile (user 2026-12-26). */
export function StatTile({ icon, tone, value, unit, label, trend, href, inset }: { icon: IconName; tone?: Tone; value: number; unit?: string; label: string; trend?: ReactNode; href?: string; inset?: boolean }) {
  const content = (
    <>
      <IconTile name={icon} tone={tone} />
      <div className="tile-text">
        <span>{label}</span>
        <CountUp value={value} unit={unit} className="big" />
        {trend}
      </div>
      {href && <Icon name="chevron_right" className="tile-chev" />}
    </>
  );
  const cls = `${inset ? 'tile-inset' : 'card'} tile${tone ? ` tone-${tone}` : ''}`;
  if (!href) return <div className={cls}>{content}</div>;
  return <AppLink href={href} className={`${cls} tile-link`}>{content}</AppLink>;
}
