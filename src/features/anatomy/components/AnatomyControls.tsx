'use client';
/* The bar above the anatomy screens: Show (3D body · Manifest), one URL each. */
import { useMemo } from 'react';
import { t } from '@/shared/copy';
import { LinkTabs } from '@/shared/ui/Tabs';
import { TAB_PATHS, type AnatomyTab } from '../lib/params';

export function AnatomyControls({ tab }: { tab: AnatomyTab }) {
  const tabs = useMemo(() => ([
    { value: 'body', label: t('anatomy.mesh_mapping_title'), href: TAB_PATHS.body },
    { value: 'manifest', label: t('anatomy.manifest_title'), href: TAB_PATHS.manifest },
  ]), []);
  return (
    <div className="toolbar ana-bar">
      <div className="fld">
        <span className="lbl" aria-hidden="true">{t('anatomy.ana_tabs_label')}</span>
        <LinkTabs label={t('anatomy.ana_tabs_label')} tabs={tabs} current={tab} />
      </div>
    </div>
  );
}
