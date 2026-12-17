'use client';
/* The bar above every anatomy tab: Show (Versions · Manifest · Mesh-ID mapping, one URL
   each) and, on Manifest and Mesh-ID mapping, the Version picker. Changing any of them asks "Discard changes?" first
   when a mapping has unsaved edits (guarded navigation). */
import { useMemo } from 'react';
import { t } from '@/shared/copy';
import { useGuardedNavigate } from '@/shared/store/navGuard';
import { SelectField } from '@/shared/ui/Field';
import { LinkTabs } from '@/shared/ui/Tabs';
import type { ModelState, ModelVersion } from '@/shared/types/admin';
import { anatomyHref, type AnatomyTab } from '../lib/params';
import { verLabel } from '../lib/view';

interface Props {
  tab: AnatomyTab;
  md: ModelState;
  /** The version shown (Manifest / Mesh-ID mapping). */
  shown?: ModelVersion;
  /** The version picked in the URL (null = live). */
  picked: number | null;
}

export function AnatomyControls({ tab, md, shown, picked }: Props) {
  const go = useGuardedNavigate();
  const versions = useMemo(
    () => md.versions.slice().sort((a, b) => b.version - a.version).map((v) => ({ value: String(v.version), label: verLabel(v) })),
    [md.versions],
  );
  const live = useMemo(() => md.versions.find((v) => v.status === 'current')?.version ?? null, [md.versions]);
  const tabs = useMemo(() => ([
    { value: 'versions', label: t('anatomy.versions_title'), href: anatomyHref('versions') },
    { value: 'manifest', label: t('anatomy.manifest_title'), href: anatomyHref('manifest', { version: picked }) },
    { value: 'mesh', label: t('anatomy.mesh_mapping_title'), href: anatomyHref('mesh', { version: picked }) },
  ]), [picked]);
  return (
    <div className="toolbar ana-bar">
      <div className="fld">
        <span className="lbl" aria-hidden="true">{t('anatomy.ana_tabs_label')}</span>
        <LinkTabs label={t('anatomy.ana_tabs_label')} tabs={tabs} current={tab} />
      </div>
      {tab !== 'versions' && shown && (
        <SelectField label={t('anatomy.version_pick')} id="ana-ver" placeholder={null} options={versions} value={String(shown.version)}
          onChange={(e) => { const n = Number(e.target.value); go(anatomyHref(tab, { version: n === live ? null : n })); }} />
      )}
    </div>
  );
}
