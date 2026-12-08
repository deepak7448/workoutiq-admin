'use client';
/* Muscle -> mesh names table. Every muscle is one row and the list is bounded by the muscle catalogue (44), so it
   isn't paged: clicking a muscle on the 3D body must be able to select (and scroll to) any row. Clicking a row
   previews it (mouse shortcut); Preview stays the keyboard path, Edit meshes opens the editor. */
import { useMemo } from 'react';
import { t } from '@/shared/copy';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import type { Muscle } from '@/shared/types/admin';
import type { Id } from '@/shared/types/data';
import type { MeshMap } from '../lib/meshForm';

interface Props {
  muscles: Muscle[];
  mapping: MeshMap;
  sel: Id | null;
  editable: boolean;
  label: string;
  onPreview: (id: Id) => void;
  onEdit: (id: Id) => void;
}

export function MeshTable({ muscles, mapping, sel, editable, label, onPreview, onEdit }: Props) {
  const columns = useMemo<Column<Muscle>[]>(() => [
    { id: 'muscle', header: t('anatomy.mesh_col_muscle'), rowHeader: true, cell: (m) => <span data-mesh-row={m.id}>{m.display_name}</span> },
    {
      id: 'mesh', header: t('anatomy.mesh_col_mesh'),
      cell: (m) => {
        const names = mapping[m.id] ?? [];
        return <div className="chips">{names.length ? names.map((n) => <span key={n} className="pchip ro sm mono">{n}</span>) : <span className="muted">{t('common.mesh_none')}</span>}</div>;
      },
    },
    {
      id: 'actions', header: t('common.col_actions'), nowrap: true,
      cell: (m) => (
        <div className="row-x nw">
          <Button size="sm" icon="visibility" aria-label={t('anatomy.mesh_preview_for', { name: m.display_name })} onClick={() => onPreview(m.id)}>{t('anatomy.mesh_preview')}</Button>
          {editable && <Button size="sm" icon="edit" data-mesh-edit={m.id} aria-label={t('anatomy.edit_mapping_for', { name: m.display_name })} onClick={() => onEdit(m.id)}>{t('anatomy.edit_mapping')}</Button>}
        </div>
      ),
    },
  ], [mapping, editable, onPreview, onEdit]);
  return <DataTable rows={muscles} columns={columns} rowKey={(m) => m.id} label={label} selectedKey={sel} pageSize={Math.max(25, muscles.length)}
    onRowClick={(m) => onPreview(m.id)} />;
}
