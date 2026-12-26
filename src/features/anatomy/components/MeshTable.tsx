'use client';
/* Muscle -> mesh names table: a server page of 25 muscles (searchable), each with its mesh names from the bundled
   3D body. Clicking a row previews it (mouse shortcut); Preview stays the keyboard path. Read only: the 3D body
   ships with the apps. */
import { useMemo, useState } from 'react';
import { t } from '@/shared/copy';
import { BODY_MESHES } from '@/shared/anatomy/body';
import { usePages } from '@/shared/hooks/usePages';
import type { Muscle } from '@/shared/types/admin';
import type { Id } from '@/shared/types/data';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { Pager } from '@/shared/ui/Pager';
import { SearchField } from '@/shared/ui/SearchField';
import { LoadState, NoMatchState } from '@/shared/ui/States';
import { TablePanel } from '@/shared/ui/TablePanel';

interface Props {
  sel: Id | null;
  label: string;
  onPreview: (id: Id) => void;
}

export function MeshTable({ sel, label, onPreview }: Props) {
  const [text, setText] = useState('');
  const list = usePages('anatomy:muscles', (api, o) => api.muscles.list(o), {}, { search: text, numbered: true });
  const columns = useMemo<Column<Muscle>[]>(() => [
    { id: 'muscle', header: t('anatomy.mesh_col_muscle'), rowHeader: true, cell: (m) => <span data-mesh-row={m.id}>{m.display_name}</span> },
    {
      id: 'mesh', header: t('anatomy.mesh_col_mesh'),
      cell: (m) => {
        const names = BODY_MESHES.get(m.id) ?? [];
        return <div className="chips">{names.length ? names.map((n) => <span key={n} className="pchip ro sm mono">{n}</span>) : <span className="muted">{t('common.mesh_none')}</span>}</div>;
      },
    },
    {
      id: 'actions', header: t('common.col_actions'), nowrap: true,
      cell: (m) => (
        <Button size="sm" icon="visibility" aria-label={t('anatomy.mesh_preview_for', { name: m.display_name })} onClick={() => onPreview(m.id)}>{t('anatomy.mesh_preview')}</Button>
      ),
    },
  ], [onPreview]);
  return (
    <TablePanel toolbar={<SearchField id="ana-q" label={t('muscles.search_label')} placeholder={t('muscles.search_placeholder')} value={text} onChange={setText} />}>
      <LoadState q={list.query} area="anatomy">{(page) => (
        <>
          <DataTable rows={page.items} columns={columns} rowKey={(m) => m.id} label={label} selectedKey={sel} server={{ onSort: list.sortBy, busy: list.busy }}
            onRowClick={(m) => onPreview(m.id)}
            empty={<NoMatchState text={t('muscles.empty_title')} clearLabel={t('muscles.empty_action')} onClear={() => setText('')} />} />
          <Pager pager={list.pager} />
        </>
      )}</LoadState>
    </TablePanel>
  );
}
