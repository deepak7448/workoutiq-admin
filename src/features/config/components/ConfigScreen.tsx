'use client';
/* 13 App config: the two feature flags (switches), the maintenance message (with a character count), the minimum
   app version, the names used in the "New sign-in" email, the limits, image sizes, free plan, upload limits, coach
   limits, the test purchase accounts, how many own foods and exercises a person may keep, and the DPDP settings:
   data retention and the privacy contact. Each change is checked here first, then confirmed, then written (and
   audited) one setting at a time. Unsaved text asks "Discard changes?" on leave.
   Roles without config.edit see the values read-only. */
import { useEffect, useState, type FormEvent } from 'react';
import { t } from '@/shared/copy';
import { useInvalidToast } from '@/shared/hooks/useInvalidToast';
import { PageHeader } from '@/shared/layout/PageHeader';
import { getApi } from '@/shared/lib/api';
import { msgText } from '@/shared/lib/api/msg';
import { useQuery } from '@/shared/lib/api/query';
import type { AdminConfig } from '@/shared/lib/api/types';
import { useUnsavedChanges } from '@/shared/store/navGuard';
import { useToast } from '@/shared/store/toast';
import { CheckboxGroup, Switch } from '@/shared/ui/Choice';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { FieldError, ReadOnlyField, TextAreaField, TextField } from '@/shared/ui/Field';
import { SettingRow } from '@/shared/ui/SettingRow';
import { LoadState, NoteBox } from '@/shared/ui/States';
import { useCan } from '@/features/auth/components/Can';
import { configLabel } from '@/shared/lib/people';
import { CardTitle } from '@/shared/ui/Card';
import { SANDBOX_PATH } from '@/shared/lib/domain/config';
import {
  checkSetting, COACH_BUDGET_PATH, GRIEVANCE_FIELDS, RETENTION_FIELDS, COACH_FIXED_REPLIES_PATH, COACH_LIMIT_FIELDS, COACH_PRICE_FIELDS, confirmCopy, DURATION_PATH, durationText, fieldErrorTexts, FLAG_HELP, FLAGS, IMAGE_FIELDS, joinRanges, LIMIT_GROUPS, LIMITS_ENABLED_PATH,
  NAME_FIELDS, OWN_ITEM_FIELDS, RANGES_PATH, rangeOf, rangeOptions, ROUTINES_FIELD, SETTING_PATHS, splitIds, splitRanges, textValues, UPLOAD_FIELDS,
  type Change, type NumberField, type TextSetting,
} from '../lib/config';
import { SettingCard } from './SettingCard';

// One id per field path, so an error (local or a server 422 path) can focus its field.
const fieldId = (path: string) => `f-${path}`;
const isTextSetting = (k: string): k is TextSetting => k in SETTING_PATHS;
// The coach fields with a note of their own (read with the field, after the card's help).
const COACH_NOTE_IDS: Record<string, string> = { [COACH_FIXED_REPLIES_PATH]: 'cfg-coach-fixed', [COACH_BUDGET_PATH]: 'cfg-coach-budget' };

function ConfigForm({ c }: { c: AdminConfig }) {
  const edit = useCan('config', 'edit');
  const saved = textValues(c);
  const [draft, setDraft] = useState<Record<string, string | undefined>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<Change | null>(null);
  // Focus moves after the commit: the error is then in aria-describedby, and a closed dialog has given the page back.
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null);
  const toast = useToast();
  const invalidToast = useInvalidToast();
  const value = (path: string) => draft[path] ?? saved[path];
  const setValue = (path: string, v: string) => setDraft((d) => ({ ...d, [path]: v }));
  useUnsavedChanges(edit && Object.entries(draft).some(([path, v]) => v !== undefined && v !== saved[path]));
  useEffect(() => { if (focusRequest) document.getElementById(focusRequest.id)?.focus(); }, [focusRequest]);
  const maxMessage = c.maintenance_message_max_chars;
  const maxName = c.client_name_max_chars;
  const maxAccounts = c.sandbox_purchase_accounts_max;

  // Errors belong to one setting: a new check or server answer replaces that setting's errors only.
  const showErrors = (s: TextSetting, texts: Record<string, string>) => {
    setErrors((e) => {
      const next = { ...e };
      for (const p of SETTING_PATHS[s]) delete next[p];
      return { ...next, ...texts };
    });
    // the first error on screen (texts can arrive in any order, e.g. a cross-field rule checked last)
    const first = SETTING_PATHS[s].find((path) => texts[path]);
    if (!first) return;
    invalidToast(texts);
    setFocusRequest({ id: fieldId(first) });
  };
  const save = (s: TextSetting) => (e: FormEvent) => {
    e.preventDefault();
    const { change, errors: found } = checkSetting(s, value, c);
    showErrors(s, fieldErrorTexts(s, found, c));
    if (Object.keys(found).length === 0) setPending(change);
  };

  const copy = pending ? confirmCopy(pending, c) : null;
  const done = () => {
    if (!pending || !copy) return;
    if (isTextSetting(pending.key)) {
      const paths = SETTING_PATHS[pending.key];
      setDraft((d) => ({ ...d, ...Object.fromEntries(paths.map((p) => [p, undefined])) }));
    }
    setPending(null);
    toast.show(copy.toast, 'success');
  };
  const refused = (key: Change['key'], fields: Parameters<typeof fieldErrorTexts>[1]) => {
    const texts = isTextSetting(key) ? fieldErrorTexts(key, fields, c) : {};
    // A path with no field here (the whole object, or `key`) must still say something.
    if (isTextSetting(key) && Object.keys(texts).length) showErrors(key, texts);
    else toast.show(t('config.save_error_invalid'), 'error');
  };

  const numberField = (f: NumberField, describedBy?: string) => {
    const unit = f.unit ? t(f.unit) : '';
    const isLength = f.path === DURATION_PATH;
    const range = rangeOf(c, f.path);
    if (!range) return null;
    if (!edit) {
      const shown = isLength ? durationText(saved[f.path]) : `${saved[f.path]} ${unit}`.trim();
      return <ReadOnlyField key={f.path} label={t(f.label)}><span className="mono">{shown}</span></ReadOnlyField>;
    }
    const { min, max } = range;
    const rangeText = f.rangeText ? t(f.rangeText, { min, max }) : t('config.limit_range', { min, max, unit });
    const duration = isLength ? durationText(value(f.path)) : null;
    return (
      <TextField key={f.path} id={fieldId(f.path)} label={t(f.label)} error={errors[f.path]} className="mono" describedBy={describedBy}
        help={duration ? t('config.limit_range_duration', { range: rangeText, duration }) : rangeText}
        type="number" inputMode="numeric" step={1} min={min} max={max} autoComplete="off"
        value={value(f.path)} onChange={(e) => setValue(f.path, e.target.value)} />
    );
  };
  const freeRanges = splitRanges(value(RANGES_PATH));
  const planLimitsOn = value(LIMITS_ENABLED_PATH) === 'true';
  const planLimitsError = errors[LIMITS_ENABLED_PATH];
  const planFieldHelp = planLimitsOn ? 'cfg-plans-help' : 'cfg-plans-help cfg-plans-off';

  return (
    <div className="stack measure-settings">
      {!edit && <NoteBox icon="visibility">{t('common.read_only_note')}</NoteBox>}

      <section className="card" aria-labelledby="cfg-flags-t">
        <CardTitle id="cfg-flags-t">{t('config.flags_title')}</CardTitle>
        {FLAGS.map((k) => (edit ? (
          <SettingRow key={k} id={`cfg-${k}`} label={configLabel(k)} help={t(FLAG_HELP[k])}>
            {({ labelId, helpId }) => <Switch checked={c.values[k]} labelledBy={labelId} describedBy={helpId} onToggle={() => setPending({ key: k, value: !c.values[k] })} />}
          </SettingRow>
        ) : <ReadOnlyField key={k} label={configLabel(k)}>{t(c.values[k] ? 'config.on' : 'config.off')}</ReadOnlyField>))}
      </section>

      <SettingCard id="cfg-maint" title={t('config.maintenance_title')} saveLabel={t('config.confirm')} edit={edit} onSubmit={save('maintenance_message')}>
        {edit ? (
          <div>
            <TextAreaField id={fieldId('maintenance_message')} label={t('config.maintenance_label')} help={t('config.maintenance_helper', { max: maxMessage })} rows={3}
              value={value('maintenance_message')} error={errors.maintenance_message}
              onChange={(e) => setValue('maintenance_message', e.target.value)} />
            <p className="char-count mono">{t('config.char_count', { n: value('maintenance_message').length, max: maxMessage })}</p>
          </div>
        ) : <ReadOnlyField label={t('config.maintenance_label')}>{saved.maintenance_message}</ReadOnlyField>}
      </SettingCard>

      <SettingCard id="cfg-minv" title={t('config.min_version_title')} saveLabel={t('config.confirm')} edit={edit} onSubmit={save('min_app_version')}>
        {edit ? (
          <div className="measure-field">
            <TextField id={fieldId('min_app_version')} label={t('config.min_version_label')} help={t('config.min_version_helper')}
              value={value('min_app_version')} error={errors.min_app_version} inputMode="decimal" autoComplete="off"
              onChange={(e) => setValue('min_app_version', e.target.value)} />
          </div>
        ) : <ReadOnlyField label={t('config.min_version_label')}>{saved.min_app_version}</ReadOnlyField>}
      </SettingCard>

      <SettingCard id="cfg-names" title={t('config.names_title')} help={t('config.names_help')} saveLabel={t('config.save_names')} edit={edit} onSubmit={save('client_names')}>
        <div className="form-grid">
          {NAME_FIELDS.map(({ key, label }) => {
            const path = `client_names.${key}`;
            if (!edit) return <ReadOnlyField key={path} label={t(label)}>{saved[path]}</ReadOnlyField>;
            return (
              <div key={path}>
                <TextField id={fieldId(path)} label={t(label)} help={t('config.name_helper', { max: maxName })} describedBy="cfg-names-help"
                  error={errors[path]} autoComplete="off" value={value(path)} onChange={(e) => setValue(path, e.target.value)} />
                <p className="char-count mono">{t('config.char_count', { n: value(path).length, max: maxName })}</p>
              </div>
            );
          })}
        </div>
      </SettingCard>

      <SettingCard id="cfg-limits" title={t('config.limits_title')} saveLabel={t('config.save_limits')} edit={edit} onSubmit={save('limits')}>
        {LIMIT_GROUPS.map((g) => (
          <fieldset key={g.title} className="fs">
            <legend className="fs-title">{t(g.title)}</legend>
            <div className="form-grid">{g.fields.map((f) => numberField(f))}</div>
          </fieldset>
        ))}
      </SettingCard>

      <SettingCard id="cfg-images" title={t('config.image_sizes_title')} help={t('config.image_sizes_help')} saveLabel={t('config.save_image_sizes')} edit={edit} onSubmit={save('image_sizes')}>
        <div className="form-grid">{IMAGE_FIELDS.map((f) => numberField(f, 'cfg-images-help'))}</div>
      </SettingCard>

      <SettingCard id="cfg-plans" title={t('config.plans_title')} help={t('config.plans_help')} saveLabel={t('config.save_plans')} edit={edit} onSubmit={save('plans')}>
        {/* Unlike the feature switches, this one is saved with the card: the server takes `plans` as one value. */}
        {edit ? (
          <div>
            <SettingRow id="cfg-plans-limits" label={t('config.plans_limits')} help={t('config.plans_limits_help')}>
              {({ labelId, helpId }) => (
                <Switch id={fieldId(LIMITS_ENABLED_PATH)} checked={planLimitsOn} labelledBy={labelId}
                  describedBy={planLimitsError ? `${helpId} cfg-plans-limits-e` : helpId}
                  onToggle={() => setValue(LIMITS_ENABLED_PATH, String(!planLimitsOn))} />
              )}
            </SettingRow>
            {planLimitsError && <FieldError id="cfg-plans-limits-e">{planLimitsError}</FieldError>}
          </div>
        ) : <ReadOnlyField label={t('config.plans_limits')}>{t(planLimitsOn ? 'config.on' : 'config.off')}</ReadOnlyField>}
        {!planLimitsOn && <div id="cfg-plans-off"><NoteBox>{t('config.plans_limits_off_note')}</NoteBox></div>}
        <div className="form-grid">
          {numberField(ROUTINES_FIELD, planFieldHelp)}
          {edit ? (
            <CheckboxGroup id={fieldId(RANGES_PATH)} describedBy={planFieldHelp} legend={t('config.free_ranges_legend')} options={rangeOptions} error={errors[RANGES_PATH]}
              value={freeRanges} onChange={(v) => setValue(RANGES_PATH, joinRanges(v))} />
          ) : (
            <ReadOnlyField label={t('config.free_ranges_legend')}>
              {rangeOptions.filter((o) => freeRanges.includes(o.value)).map((o) => o.label).join(', ')}
            </ReadOnlyField>
          )}
        </div>
      </SettingCard>

      <SettingCard id="cfg-uploads" title={t('config.uploads_title')} saveLabel={t('config.save_uploads')} edit={edit} onSubmit={save('uploads')}>
        <div className="form-grid">{UPLOAD_FIELDS.map((f) => numberField(f))}</div>
      </SettingCard>

      <SettingCard id="cfg-coach" title={t('config.coach_title')} help={t('config.coach_help')} saveLabel={t('config.save_coach')} edit={edit} onSubmit={save('coach')}>
        <div className="form-grid">
          {COACH_LIMIT_FIELDS.map((f) => numberField(f, ['cfg-coach-help', COACH_NOTE_IDS[f.path]].filter(Boolean).join(' ')))}
        </div>
        <p className="help" id={COACH_NOTE_IDS[COACH_FIXED_REPLIES_PATH]}>{t('config.coach_fixed_replies_note')}</p>
        <p className="help" id={COACH_NOTE_IDS[COACH_BUDGET_PATH]}>{t('config.coach_budget_reached_note')}</p>
        {/* the prices are placeholders until set from the provider's price list, so they say so (no fake numbers passed off as real) */}
        <div id="cfg-coach-prices"><NoteBox>{t('config.coach_prices_placeholder')}</NoteBox></div>
        <div className="form-grid">{COACH_PRICE_FIELDS.map((f) => numberField(f, 'cfg-coach-help cfg-coach-prices'))}</div>
      </SettingCard>

      <SettingCard id="cfg-sandbox" title={t('config.sandbox_title')} help={t('config.sandbox_help')} saveLabel={t('config.save_sandbox')} edit={edit} onSubmit={save(SANDBOX_PATH)}>
        {edit ? (
          <div>
            <TextAreaField id={fieldId(SANDBOX_PATH)} label={t('config.sandbox_label')} help={t('config.sandbox_helper', { max: maxAccounts })} describedBy="cfg-sandbox-help"
              rows={4} className="mono" spellCheck={false} autoCapitalize="off" autoComplete="off"
              value={value(SANDBOX_PATH)} error={errors[SANDBOX_PATH]} onChange={(e) => setValue(SANDBOX_PATH, e.target.value)} />
            <p className="char-count mono">{t('config.sandbox_count', { n: splitIds(value(SANDBOX_PATH)).length, max: maxAccounts })}</p>
          </div>
        ) : (
          <ReadOnlyField label={t('config.sandbox_label')}>
            {c.values.sandbox_purchase_accounts.length ? <span className="mono">{c.values.sandbox_purchase_accounts.join(', ')}</span> : t('config.sandbox_none')}
          </ReadOnlyField>
        )}
      </SettingCard>

      <SettingCard id="cfg-retention" title={t('config.retention_title')} help={t('config.retention_help')} saveLabel={t('config.save_retention')} edit={edit} onSubmit={save('retention')}>
        <div className="form-grid">{RETENTION_FIELDS.map((f) => numberField(f, 'cfg-retention-help cfg-retention-storage'))}</div>
        <p className="help" id="cfg-retention-storage">{t('config.retention_storage_note')}</p>
      </SettingCard>

      <SettingCard id="cfg-own" title={t('config.own_items_title')} help={t('config.own_items_help')} saveLabel={t('config.save_own_items')} edit={edit} onSubmit={save('own_items')}>
        <div className="form-grid">{OWN_ITEM_FIELDS.map((f) => numberField(f, 'cfg-own-help'))}</div>
      </SettingCard>

      <SettingCard id="cfg-grievance" title={t('config.grievance_title')} help={t('config.grievance_help')} saveLabel={t('config.save_grievance')} edit={edit} onSubmit={save('grievance_contact')}>
        <NoteBox icon={c.values.grievance_contact ? 'lock' : 'warning'}>{t(c.values.grievance_contact ? 'config.grievance_cant_clear' : 'config.grievance_not_set')}</NoteBox>
        <div className="form-grid">
          {GRIEVANCE_FIELDS.map((f) => {
            const path = `grievance_contact.${f.key}`;
            const label = t(`config.grievance_labels.${f.key}`);
            if (!edit) return <ReadOnlyField key={path} label={label}>{saved[path] || t('config.grievance_not_set_short')}</ReadOnlyField>;
            return (
              <TextField key={path} id={fieldId(path)} label={label} describedBy="cfg-grievance-help" type={f.type}
                help={f.key === 'breach_contact_email' ? t('config.grievance_breach_helper') : undefined}
                error={errors[path]} autoComplete="off" spellCheck={false} value={value(path)} onChange={(e) => setValue(path, e.target.value)} />
            );
          })}
        </div>
      </SettingCard>

      {edit && pending && copy && (
        <ConfirmDialog
          open
          id="cfg-dlg"
          title={copy.title}
          body={copy.body}
          warning={copy.warning}
          confirmLabel={copy.confirm}
          icon={copy.icon}
          onCancel={() => setPending(null)}
          run={(signal) => getApi().config.set(pending.key, pending.value, { signal })}
          onDone={done}
          onError={(e) => {
            const key = pending.key;
            setPending(null);
            if (e.kind === 'validation') refused(key, e.fields);
            else if (e.msg) toast.show(msgText(e.msg), 'error');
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
