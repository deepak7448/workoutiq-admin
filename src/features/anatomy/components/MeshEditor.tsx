'use client';
/* "Meshes for {muscle}": the muscle's meshes as removable chips and an Add mesh pick list. The list holds only this
   version's manifest names that no muscle uses yet. There is no text input anywhere in this panel: a mesh ID can't
   be typed. After opening, adding or removing, focus goes to the pick list (or the heading when nothing is left). */
import { useEffect, useRef, useState } from 'react';
import { t } from '@/shared/copy';
import { Button, IconButton } from '@/shared/ui/Button';
import { SelectField } from '@/shared/ui/Field';
import { CardTitle } from '@/shared/ui/Card';

interface Props {
  muscleName: string;
  versionLabel: string;
  names: string[];
  /** Pick-list options: manifest names no muscle uses (manifest order). */
  available: string[];
  error?: string;
  /** Bumps when the editor should take focus (opened, after add / remove / a failed save). */
  focusTick: number;
  onAdd: (name: string) => void;
  onRemove: (name: string) => void;
}

export function MeshEditor({ muscleName, versionLabel, names, available, error, focusTick, onAdd, onRemove }: Props) {
  const [pick, setPick] = useState('');
  const [pickErr, setPickErr] = useState(false);
  const head = useRef<HTMLHeadingElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const value = available.includes(pick) ? pick : '';

  useEffect(() => {
    if (!focusTick) return;
    const sel = box.current?.querySelector<HTMLSelectElement>('#mesh-pick');
    if (sel && !sel.disabled) sel.focus();
    else head.current?.focus();
  }, [focusTick]);

  return (
    <section className="card" data-mesh-editor ref={box} aria-labelledby="mesh-ed-h">
      <CardTitle id="mesh-ed-h" tabIndex={-1} ref={head}>{t('anatomy.editing_muscle', { name: muscleName })}</CardTitle>
      <p className="cap">{versionLabel}</p>
      <ul className="chips ana-chips" aria-labelledby="mesh-ed-h">
        {names.length ? names.map((n) => (
          <li key={n} className="pchip mono">{n}<IconButton icon="close" label={t('anatomy.remove_mesh', { mesh: n })} onClick={() => onRemove(n)} /></li>
        )) : <li className="muted">{t('common.mesh_none')}</li>}
      </ul>
      <div className="toolbar ana-pick">
        <SelectField id="mesh-pick" className="mono" label={t('anatomy.add_mesh')} placeholder={t('anatomy.mesh_choose')}
          help={available.length ? t('anatomy.mesh_must_come_from_manifest') : t('anatomy.mesh_all_used')}
          error={pickErr ? t('anatomy.mesh_pick_first') : error} disabled={!available.length} value={value}
          options={available.map((n) => ({ value: n, label: n }))}
          onChange={(e) => { setPick(e.target.value); setPickErr(false); }} />
        {available.length > 0 && (
          <Button icon="add" aria-label={t('anatomy.add_mesh')} onClick={() => {
            // nothing picked: an inline error at the pick list, never a silent no-op
            if (!value) { setPickErr(true); box.current?.querySelector<HTMLSelectElement>('#mesh-pick')?.focus(); return; }
            setPickErr(false); onAdd(value); setPick('');
          }}>{t('common.add')}</Button>
        )}
      </div>
    </section>
  );
}
