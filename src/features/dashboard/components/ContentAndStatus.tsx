'use client';
/* The bottom row: Content overview (five counts) and System status (the API answered, and whether the server reached
   its database). There is no "Last backup" row: the server reports no backups, and we never show made-up numbers. */
import { t, type CopyKey } from '@/shared/copy';
import type { DashboardData } from '@/shared/lib/api/types';
import { AREA_ICONS } from '@/shared/layout/SideNav';
import { Card, CountUp } from '@/shared/ui/Card';
import { IconTile, type IconName, type Tone } from '@/shared/ui/Icon';
import { KeyValueTable } from '@/shared/ui/KeyValueTable';
import { Tag } from '@/shared/ui/Tag';

const CONTENT: { id: keyof DashboardData['content']; label: CopyKey; icon: IconName; tone: Tone }[] = [
  { id: 'exercises', label: 'dashboard.count_exercises', icon: AREA_ICONS.exercises, tone: 'accent' },
  { id: 'programs', label: 'dashboard.count_programs', icon: AREA_ICONS.programs, tone: 'violet' },
  { id: 'muscle_groups', label: 'dashboard.count_muscle_groups', icon: AREA_ICONS.muscles, tone: 'green' },
  { id: 'foods', label: 'dashboard.count_foods', icon: AREA_ICONS.nutrition, tone: 'gold' },
  { id: 'media_files', label: 'dashboard.count_media_files', icon: AREA_ICONS.media, tone: 'accent' },
];

export function ContentOverview({ content }: { content: DashboardData['content'] }) {
  return (
    <Card className="content-sum" title={t('dashboard.content_title')} titleId="content-overview" icon="layers" lead={t('dashboard.content_lead')}>
      <ul className="mini-stats">
        {CONTENT.map((c) => (
          <li key={c.id}>
            <IconTile name={c.icon} tone={c.tone} />
            <CountUp value={content[c.id]} className="mini-num" />
            <span>{t(c.label)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function SystemStatus({ databaseOk }: { databaseOk: boolean }) {
  const rows = [
    // this card only renders once the API answered
    { id: 'api', label: t('dashboard.status_api'), value: <Tag tone="ok" icon="check_circle">{t('dashboard.status_api_ok')}</Tag> },
    {
      id: 'db',
      label: t('dashboard.status_db'),
      value: databaseOk
        ? <Tag tone="ok" icon="check_circle">{t('dashboard.status_db_ok')}</Tag>
        : <Tag tone="bad" icon="error">{t('dashboard.status_db_down')}</Tag>,
    },
  ];
  return (
    <Card
      className="status"
      title={t('dashboard.status_title')}
      titleId="system-status"
      icon="server"
      lead={t('dashboard.status_lead')}
      actions={databaseOk
        ? <Tag tone="ok" icon="check_circle">{t('dashboard.status_all_ok')}</Tag>
        : <Tag tone="warn" icon="warning">{t('dashboard.status_issue')}</Tag>}
    >
      <KeyValueTable rows={rows} label={t('dashboard.status_title')} />
    </Card>
  );
}
