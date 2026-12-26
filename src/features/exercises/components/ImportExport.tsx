'use client';
/* Import / Export on the Exercises list (API.md §19 "Exercises CSV").
   - Export CSV: the rows the list shows now (its filters, search and sort), downloaded as exercises.csv. Over 1,000
     rows the server refuses: a toast says to narrow the filters.
   - Import CSV (roles that may create and edit): the shared ImportDialog with the exercises' endpoints and wording. */
import { useState } from 'react';
import { t } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { getApi } from '@/shared/lib/api';
import type { ExerciseFilters, ExerciseSort, ListQuery } from '@/shared/lib/api/types';
import { downloadBlob } from '@/shared/lib/files';
import { useToast } from '@/shared/store/toast';
import { ImportDialog } from '@/shared/ui/ImportDialog';
import { MenuButton, type MenuItem } from '@/shared/ui/MenuButton';
import { useCan } from '@/features/auth/components/Can';
import { IMPORT_COLUMNS, IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, READ_ONLY_COLUMNS } from '../lib/importColumns';

const REQUIREMENTS = [t('exercises.import.req_header'), t('exercises.import.req_update'), t('exercises.import.req_create'), t('exercises.import.req_preview')];

function ExerciseImport({ onClose }: { onClose: () => void }) {
  return (
    <ImportDialog title={t('exercises.import.title')} lead={t('exercises.import.lead')} info={t('exercises.import.info')}
      requirements={REQUIREMENTS} columns={IMPORT_COLUMNS} readOnlyColumns={READ_ONLY_COLUMNS}
      maxBytes={IMPORT_MAX_BYTES} maxRows={IMPORT_MAX_ROWS} doneBody={t('exercises.import.done_body')}
      templateName="exercises-template.csv" template={(signal) => getApi().exercises.importTemplate({ signal })}
      preview={(file, signal) => getApi().exercises.importPreview(file, { signal })}
      apply={(token, signal) => getApi().exercises.importApply(token, { signal })} onClose={onClose} />
  );
}

export function ImportExportMenu({ exportQuery }: { exportQuery: () => ListQuery<ExerciseFilters, ExerciseSort> }) {
  const toast = useToast();
  const exporting = useAction('ex-export');
  const canCreate = useCan('exercises', 'create');
  const canEdit = useCan('exercises', 'edit');
  const [importing, setImporting] = useState(false);

  const exportCsv = async () => {
    const r = await exporting.run((signal) => getApi().exercises.exportCsv({ ...exportQuery(), signal }), { kind: 'action', label: t('exercises.export.action'), busy: t('exercises.export.busy') });
    if (r.ok) { downloadBlob(r.data, 'exercises.csv'); toast.show(t('exercises.export.done'), 'success', { key: 'ex-export' }); }
    else if (r.error.kind === 'validation') toast.show(t('exercises.export.too_large', { max: r.error.fields?.rows?.params?.max ?? 1000 }), 'warning', { key: 'ex-export' });
  };

  const items: MenuItem[] = [{ id: 'export', label: t('exercises.export.action'), icon: 'download', onSelect: () => void exportCsv() }];
  if (canCreate && canEdit) items.push({ id: 'import', label: t('exercises.import.action'), icon: 'upload_file', onSelect: () => setImporting(true) });
  return (
    <>
      <MenuButton label={t('exercises.import_export')} icon="import_export" items={items} />
      {exporting.statusSlot}
      {importing && <ExerciseImport onClose={() => setImporting(false)} />}
    </>
  );
}
