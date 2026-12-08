'use client';
/* 13 App config: the two feature flags (switches), the maintenance message (with a character count) and the minimum
   app version. Each change is checked here first, then confirmed, then written (and audited) one setting at a time.
   Unsaved text asks "Discard changes?" on leave. Roles without config.edit see the values read-only. */
import { useState } from 'react';
import { t } from '@/shared/copy';
import { useInvalidToast } from '@/shared/hooks/useInvalidToast';
import { PageHeader } from '@/shared/layout/PageHeader';
import { getApi } from '@/shared/lib/api';
import { fieldTexts, msgText } from '@/shared/lib/api/msg';
import { useQuery } from '@/shared/lib/api/query';
import { validateMaintenance, validateMinVersion } from '@/shared/lib/domain/config';
import { useUnsavedChanges } from '@/shared/store/navGuard';
import { useToast } from '@/shared/store/toast';
import type { AppConfig } from '@/shared/types/data';
import { Button } from '@/shared/ui/Button';
import { Switch } from '@/shared/ui/Choice';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { ReadOnlyField, TextAreaField, TextField } from '@/shared/ui/Field';
import { SettingRow } from '@/shared/ui/SettingRow';
import { LoadState, NoteBox } from '@/shared/ui/States';
import { useCan } from '@/features/auth/components/Can';
import { configLabel } from '@/shared/lib/people';
import { CardTitle } from '@/shared/ui/Card';
import { confirmCopy, FLAG_HELP, FLAGS, textValues, type Change } from '../lib/config';

type TextKey = 'maintenance_message' | 'min_app_version';
const FIELD_ID: Record<TextKey, string> = { maintenance_message: 'f-maintenance_message', min_app_version: 'f-min_app_version' };

function ConfigForm({ c }: { c: AppConfig }) {
  const edit = useCan('config', 'edit');
  const saved = textValues(c);
  const [draft, setDraft] = useState<Partial<Record<TextKey, string>>>({});
  const [errors, setErrors] = useState<Partial<Record<TextKey, string>>>({});
  const [pending, setPending] = useState<Change | null>(null);
  const toast = useToast();
  const invalidToast = useInvalidToast();
  const value = (k: TextKey) => draft[k] ?? saved[k];
  useUnsavedChanges(edit && (['maintenance_message', 'min_app_version'] as const).some((k) => draft[k] !== undefined && draft[k] !== saved[k]));
  const max = c.maintenance_message_max_chars;

  const fail = (k: TextKey, text: string) => { setErrors((e) => ({ ...e, [k]: text })); invalidToast({ [k]: text }, FIELD_ID[k]); };
  const apply = (k: TextKey) => {
    setErrors((e) => ({ ...e, [k]: undefined }));
    const v = value(k);
    if (k === 'maintenance_message') {
      const e = validateMaintenance(v, max);
      if (e) { fail(k, msgText(e)); return; }
      setPending({ key: k, value: v.trim() });
    } else {
      const e = validateMinVersion(v, c.min_app_version_pattern);
      if (e) { fail(k, msgText(e)); return; }
      setPending({ key: k, value: v.trim() });
    }
  };

  const copy = pending ? confirmCopy(pending) : null;
  const done = () => {
    if (!pending || !copy) return;
    if (pending.key === 'maintenance_message' || pending.key === 'min_app_version') {
      const k = pending.key;
      setDraft((d) => ({ ...d, [k]: undefined }));
    }
    setPending(null);
    toast.show(copy.toast, 'success');
  };

  return (
    <div className="stack measure-settings">
      <section className="card" aria-labelledby="cfg-flags-t">
        <CardTitle id="cfg-flags-t">{t('config.flags_title')}</CardTitle>
        {FLAGS.map((k) => (
          <SettingRow key={k} id={`cfg-${k}`} label={configLabel(k)} help={t(FLAG_HELP[k])}>
            {({ labelId, helpId }) => (edit
              ? <Switch checked={c[k]} labelledBy={labelId} describedBy={helpId} onToggle={() => setPending({ key: k, value: !c[k] })} />
              : <span className="ro-val">{t(c[k] ? 'config.on' : 'config.off')}</span>)}
          </SettingRow>
        ))}
      </section>

      <section className="card" aria-labelledby="cfg-maint-t">
        <CardTitle id="cfg-maint-t">{t('config.maintenance_title')}</CardTitle>
        {edit ? (
          <>
            <TextAreaField id={FIELD_ID.maintenance_message} label={t('config.maintenance_label')} help={t('config.maintenance_helper', { max })} rows={3}
              value={value('maintenance_message')} error={errors.maintenance_message}
              onChange={(e) => setDraft((d) => ({ ...d, maintenance_message: e.target.value }))} />
            <p className="char-count">{t('config.char_count', { n: value('maintenance_message').length, max })}</p>
            <div className="card-actions"><Button icon="check" onClick={() => apply('maintenance_message')}>{t('config.confirm')}</Button></div>
          </>
        ) : <ReadOnlyField label={t('config.maintenance_label')}>{saved.maintenance_message}</ReadOnlyField>}
      </section>

      <section className="card" aria-labelledby="cfg-minv-t">
        <CardTitle id="cfg-minv-t">{t('config.min_version_title')}</CardTitle>
        {edit ? (
          <>
            <div className="measure-field">
              <TextField id={FIELD_ID.min_app_version} label={t('config.min_version_label')} help={t('config.min_version_helper')}
                value={value('min_app_version')} error={errors.min_app_version} inputMode="decimal" autoComplete="off"
                onChange={(e) => setDraft((d) => ({ ...d, min_app_version: e.target.value }))} />
            </div>
            <div className="card-actions"><Button icon="check" onClick={() => apply('min_app_version')}>{t('config.confirm')}</Button></div>
          </>
        ) : <ReadOnlyField label={t('config.min_version_label')}>{saved.min_app_version}</ReadOnlyField>}
      </section>

      {!edit && <NoteBox icon="visibility">{t('common.read_only_note')}</NoteBox>}

      {edit && pending && copy && (
        <ConfirmDialog
          open
          id="cfg-dlg"
          title={copy.title}
          body={copy.body}
          confirmLabel={copy.confirm}
          icon={copy.icon}
          onCancel={() => setPending(null)}
          run={(signal) => getApi().config.set(pending.key, pending.value, { signal })}
          onDone={done}
          onError={(e) => {
            setPending(null);
            if (e.kind === 'validation') {
              const fe = fieldTexts(e.fields);
              const k = (Object.keys(fe)[0] ?? '') as TextKey;
              if (k in FIELD_ID) fail(k, fe[k]);
            } else if (e.msg) toast.show(msgText(e.msg), 'error');
          }}
        />
      )}
    </div>
  );
}

export function ConfigScreen() {
  const q = useQuery('config', (api, signal) => api.config.get({ signal }));
  return (
    <div className="screen">
      <PageHeader title={t('config.title')} />
      <LoadState q={q} area="config" shape="cards">{(c) => <ConfigForm c={c} />}</LoadState>
    </div>
  );
}
