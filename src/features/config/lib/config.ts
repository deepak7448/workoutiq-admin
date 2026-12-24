/* App config changes: one setting per change, each with a confirm step (title, body, button, toast). Pure.
   The form keeps every editable field as a string under its path in ConfigValues ('maintenance_message',
   'client_names.admin', 'limits.workout.max_kg', 'image_sizes.thumb_side'), the same paths the server uses in its 422
   answers. `c` is the server's AdminConfig; every range and pattern comes from it. */
import { t, type CopyKey } from '@/shared/copy';
import type { Msg } from '@/shared/lib/api/errors';
import { msgText } from '@/shared/lib/api/msg';
import type { AdminConfig, ConfigValues } from '@/shared/lib/api/types';
import {
  GRIEVANCE_PATH, lowersOwnItems, lowersWorkoutLimit, PROGRESS_RANGES, SANDBOX_PATH, validateClientNames, validateGrievanceContact, validateMaintenance,
  validateMinVersion, validateNumberSetting, validateSandboxAccounts, type NumberSetting,
} from '@/shared/lib/domain/config';
import type { GrievanceContact, Range } from '@/shared/types/data';
import { configLabel } from '@/shared/lib/people';

export type Flag = 'coach_enabled' | 'form_check_enabled';
export const FLAGS: readonly Flag[] = ['coach_enabled', 'form_check_enabled'];
export const FLAG_HELP = { coach_enabled: 'config.coach_enabled_helper', form_check_enabled: 'config.form_check_enabled_helper' } as const;

/** A setting saved from form fields (not a switch). */
export type TextSetting = 'maintenance_message' | 'min_app_version' | 'client_names' | 'sandbox_purchase_accounts' | 'grievance_contact' | NumberSetting;

/** One setting with its whole new value (what PATCH /v1/admin/config/{key} takes). */
export type Change = { [K in keyof ConfigValues]: { key: K; value: ConfigValues[K] } }[keyof ConfigValues];

export const NAME_FIELDS = [
  { key: 'mobile', label: 'config.name_mobile' },
  { key: 'admin', label: 'config.name_admin' },
] as const;

/** A whole-number field. Its label is config.limit_labels.<last path part>. The range help is "{min} to {max} {unit}",
    or `rangeText` (with {min} {max}) for a field without a unit. */
export interface NumberField { path: string; label: CopyKey; unit?: CopyKey; rangeText?: CopyKey }
const numberField = (path: string, unit?: CopyKey, rangeText?: CopyKey): NumberField =>
  ({ path, label: `config.limit_labels.${path.split('.').pop()}` as CopyKey, unit, rangeText });

export const DURATION_PATH = 'limits.workout.max_duration_s';
export const LIMIT_GROUPS: { title: CopyKey; fields: NumberField[] }[] = [
  {
    title: 'config.limits_workout_title',
    fields: [
      numberField('limits.workout.max_kg', 'config.units.kg'),
      numberField('limits.workout.max_reps', 'config.units.reps_or_seconds'),
      numberField(DURATION_PATH, 'config.units.seconds'),
      numberField('limits.workout.max_exercises', 'config.units.exercises'),
      numberField('limits.workout.max_sets_per_exercise', 'config.units.sets'),
    ],
  },
  {
    title: 'config.limits_daily_title',
    fields: ['workouts', 'health_uploads', 'new_activity_sessions', 'new_meals', 'new_photos'].map((k) => numberField(`limits.daily.${k}`, 'config.units.per_day')),
  },
];
export const IMAGE_FIELDS = [
  numberField('image_sizes.photo_max_side', 'config.units.px'),
  numberField('image_sizes.thumb_side', 'config.units.px'),
  numberField('image_sizes.avatar_side', 'config.units.px'),
  numberField('image_sizes.webp_quality', undefined, 'config.quality_range'),
];
export const LIMITS_ENABLED_PATH = 'plans.limits_enabled';
export const ROUTINES_FIELD = numberField('plans.free_routines', 'config.units.routines');
export const RANGES_PATH = 'plans.free_progress_ranges';
export const rangeOptions = PROGRESS_RANGES.map((r) => ({ value: r, label: t(`config.progress_ranges.${r}`) }));
export const UPLOAD_FIELDS = [
  numberField('uploads.photo_max_mb', 'config.units.mb'),
  numberField('uploads.max_photos_total', 'config.units.photos'),
  numberField('uploads.image_max_mb', 'config.units.mb'),
  numberField('uploads.image_min_px', 'config.units.px'),
  numberField('uploads.video_max_mb', 'config.units.mb'),
  numberField('uploads.video_max_s', 'config.units.seconds'),
];
export const COACH_BUDGET_PATH = 'coach.monthly_budget_inr';
export const COACH_FIXED_REPLIES_PATH = 'coach.fixed_replies_per_day';
export const COACH_LIMIT_FIELDS = [
  numberField('coach.daily_messages', 'config.units.messages_per_day'),
  numberField(COACH_FIXED_REPLIES_PATH, 'config.units.replies_per_day'),
  numberField('coach.max_output_tokens', 'config.units.tokens'),
  numberField(COACH_BUDGET_PATH, 'config.units.rupees'),
];
export const COACH_PRICE_FIELDS = [numberField('coach.price_per_mtok_in_inr', 'config.units.rupees'), numberField('coach.price_per_mtok_out_inr', 'config.units.rupees')];
const COACH_FIELDS = [...COACH_LIMIT_FIELDS, ...COACH_PRICE_FIELDS];
/** A number field labelled from its own setting's labels (config.<setting>_labels.<key>), for settings whose field
    names would clash with the shared limit_labels (own_items.max_exercises vs limits.workout.max_exercises). */
const settingField = (setting: string, key: string, unit: CopyKey): NumberField =>
  ({ path: `${setting}.${key}`, label: `config.${setting}_labels.${key}` as CopyKey, unit });
/** How long the nightly purge keeps what it removes (DPDP; D-9). The audit log's floor is the database's 2 years. */
export const RETENTION_FIELDS = [
  settingField('retention', 'audit_log_months', 'config.units.months'),
  settingField('retention', 'store_events_months', 'config.units.months'),
  settingField('retention', 'export_file_hours', 'config.units.hours'),
  settingField('retention', 'export_row_days', 'config.units.days'),
  settingField('retention', 'staging_upload_hours', 'config.units.hours'),
  settingField('retention', 'refresh_token_days', 'config.units.days'),
  settingField('retention', 'email_code_days', 'config.units.days'),
];
/** How many of their own foods and exercises a person may keep. */
export const OWN_ITEM_FIELDS = [
  settingField('own_items', 'max_foods', 'config.units.foods'),
  settingField('own_items', 'max_exercises', 'config.units.exercises'),
];

/** The privacy (grievance) contact's fields (DPDP; D-11), with the input's type. Labels: config.grievance_labels.<key>. */
export const GRIEVANCE_FIELDS: { key: keyof GrievanceContact; type: 'text' | 'email' }[] = [
  { key: 'officer_name', type: 'text' },
  { key: 'email', type: 'email' },
  { key: 'privacy_notice_version', type: 'text' },
  { key: 'breach_contact_email', type: 'email' },
];
const grievancePath = (k: keyof GrievanceContact) => `${GRIEVANCE_PATH}.${k}`;

const NUMBER_FIELDS: Record<NumberSetting, NumberField[]> = {
  limits: LIMIT_GROUPS.flatMap((g) => g.fields),
  image_sizes: IMAGE_FIELDS,
  plans: [ROUTINES_FIELD],
  uploads: UPLOAD_FIELDS,
  coach: COACH_FIELDS,
  retention: RETENTION_FIELDS,
  own_items: OWN_ITEM_FIELDS,
};

/** The field paths each setting owns (to clear its draft after a save, and to match 422 paths to fields). */
export const SETTING_PATHS: Record<TextSetting, string[]> = {
  maintenance_message: ['maintenance_message'],
  min_app_version: ['min_app_version'],
  client_names: NAME_FIELDS.map((f) => `client_names.${f.key}`),
  limits: NUMBER_FIELDS.limits.map((f) => f.path),
  image_sizes: IMAGE_FIELDS.map((f) => f.path),
  plans: [LIMITS_ENABLED_PATH, ROUTINES_FIELD.path, RANGES_PATH],
  uploads: UPLOAD_FIELDS.map((f) => f.path),
  coach: COACH_FIELDS.map((f) => f.path),
  sandbox_purchase_accounts: [SANDBOX_PATH],
  retention: RETENTION_FIELDS.map((f) => f.path),
  own_items: OWN_ITEM_FIELDS.map((f) => f.path),
  grievance_contact: GRIEVANCE_FIELDS.map((f) => grievancePath(f.key)),
};

const valueAt = (values: ConfigValues, path: string) =>
  path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], values);

/** A number field's allowed range. limits_ranges groups the limits by workout/daily, the others by setting.
    undefined when the config has no such setting: the screen then leaves the field out instead of crashing. */
export function rangeOf(c: AdminConfig, path: string): Range | undefined {
  const [group, key] = path.startsWith('limits.') ? path.split('.').slice(1) : path.split('.');
  return (c.limits_ranges[group as keyof AdminConfig['limits_ranges']] as Record<string, Range> | undefined)?.[key];
}

// The free ranges are a list; the form holds every field as a string, so the list is comma-joined in a fixed order
// (week, month, year) and "changed" means a different set, not a different click order.
export const joinRanges = (ranges: readonly string[]) => PROGRESS_RANGES.filter((r) => ranges.includes(r)).join(',');
export const splitRanges = (s: string): string[] => (s ? s.split(',') : []);

/** Saved values as the form's strings, by field path. */
export function textValues({ values: v }: AdminConfig): Record<string, string> {
  const values: Record<string, string> = {
    maintenance_message: v.maintenance_message,
    min_app_version: v.min_app_version,
    'client_names.mobile': v.client_names.mobile,
    'client_names.admin': v.client_names.admin,
    [LIMITS_ENABLED_PATH]: String(v.plans.limits_enabled),
    [RANGES_PATH]: joinRanges(v.plans.free_progress_ranges),
    [SANDBOX_PATH]: v.sandbox_purchase_accounts.join('\n'),
  };
  for (const f of GRIEVANCE_FIELDS) values[grievancePath(f.key)] = v.grievance_contact?.[f.key] ?? '';
  for (const fields of Object.values(NUMBER_FIELDS)) for (const f of fields) values[f.path] = String(valueAt(v, f.path));
  return values;
}

/** "120" -> 120; anything that isn't a plain integer -> NaN (the validator then says "Enter a whole number"). */
const parseWhole = (s: string): number => (/^-?\d+$/.test(s.trim()) ? Number(s) : NaN);

/** A number setting's whole value from the form's strings (starting from the saved value, so its shape is kept). */
function numberSettingFrom(s: NumberSetting, value: (path: string) => string, c: AdminConfig): ConfigValues[NumberSetting] {
  const next = structuredClone(c.values[s]) as unknown as Record<string, unknown>;
  for (const f of NUMBER_FIELDS[s]) {
    if (!rangeOf(c, f.path)) continue; // not in this config: don't add it
    const keys = f.path.split('.').slice(1);
    const last = keys.pop() as string;
    const parent = keys.reduce((o, k) => o[k] as Record<string, unknown>, next);
    parent[last] = parseWhole(value(f.path));
  }
  if (s === 'plans') {
    next.limits_enabled = value(LIMITS_ENABLED_PATH) === 'true';
    next.free_progress_ranges = splitRanges(value(RANGES_PATH));
  }
  return next as unknown as ConfigValues[NumberSetting];
}

/** The test purchase accounts typed one per line: trimmed, lowercased (the server only takes lowercase), blank lines
    dropped. */
export const splitIds = (s: string): string[] => s.split('\n').map((id) => id.trim().toLowerCase()).filter(Boolean);

/** "86400" -> "24 hours 0 minutes", for the seconds field; null when it isn't a whole number yet. */
export function durationText(seconds: string): string | null {
  const s = parseWhole(seconds);
  if (!Number.isInteger(s) || s < 0) return null;
  return t('config.duration', { h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60) });
}

// The server's field keys (API.md §3) in this screen's words, by field path first, then by setting. Keys not
// listed keep their generic text (errors.too_small "Enter {min} or more." …).
const WHOLE_NUMBER = { 'errors.field_invalid': 'config.limit_whole' } as const;
const FIELD_KEYS: Record<string, Partial<Record<string, CopyKey>>> = {
  maintenance_message: { 'errors.too_long': 'config.maintenance_too_long', 'errors.field_invalid': 'config.maintenance_hidden_chars' },
  min_app_version: { 'errors.field_invalid': 'config.min_version_format' },
  client_names: { 'errors.field_required': 'config.name_empty', 'errors.too_long': 'config.name_too_long', 'errors.field_invalid': 'config.name_chars' },
  limits: WHOLE_NUMBER,
  image_sizes: WHOLE_NUMBER,
  plans: WHOLE_NUMBER,
  uploads: WHOLE_NUMBER,
  coach: WHOLE_NUMBER,
  retention: WHOLE_NUMBER,
  own_items: WHOLE_NUMBER,
  [grievancePath('officer_name')]: { 'errors.field_invalid': 'config.grievance_name_chars' },
  [grievancePath('email')]: { 'errors.field_invalid': 'config.grievance_email_invalid' },
  [grievancePath('breach_contact_email')]: { 'errors.field_invalid': 'config.grievance_email_invalid' },
  [grievancePath('privacy_notice_version')]: { 'errors.field_invalid': 'config.grievance_version_format' },
  [RANGES_PATH]: { 'errors.field_invalid': 'config.free_ranges_none' },
  [`${RANGES_PATH}[]`]: { 'errors.field_invalid': 'config.free_ranges_unknown' },
  [SANDBOX_PATH]: { 'errors.field_invalid': 'config.sandbox_repeated' },
  [`${SANDBOX_PATH}[]`]: { 'errors.field_invalid': 'config.sandbox_bad_id' },
};
const THUMB_PATH = 'image_sizes.thumb_side';

/** The text for one field error. The server sends too_large for both thumbnail rules; a max below the range's
    max can only be the "smaller than the photo" rule. It sends field_invalid for both list rules of the test accounts;
    only "too many" carries {max}. */
function errorText(path: string, m: Msg, s: TextSetting, c: AdminConfig): string {
  if (path === THUMB_PATH && m.key === 'errors.too_large' && Number(m.params?.max) < (rangeOf(c, THUMB_PATH)?.max ?? Infinity)) {
    return msgText({ ...m, key: 'config.thumb_not_smaller' });
  }
  if (path === SANDBOX_PATH && m.key === 'errors.field_invalid' && m.params?.max !== undefined) {
    return msgText({ ...m, key: 'config.sandbox_too_many' });
  }
  const key = (FIELD_KEYS[path] ?? FIELD_KEYS[s])?.[m.key];
  return msgText(key ? { ...m, key } : m);
}

/** Field errors (local or a server 422) as text, by field path, only for fields of setting `s`. An item path
    ('plans.free_progress_ranges[1]') lands on its list's field, with the item's place in the list as {n} (from 1). */
export function fieldErrorTexts(s: TextSetting, fields: Record<string, Msg> | undefined, c: AdminConfig): Record<string, string> {
  const texts: Record<string, string> = {};
  for (const [path, m] of Object.entries(fields ?? {})) {
    const item = /^(.*)\[(\d+)\]$/.exec(path);
    const field = item ? item[1] : path;
    if (!SETTING_PATHS[s].includes(field) || texts[field]) continue;
    texts[field] = item ? errorText(`${field}[]`, { ...m, params: { ...m.params, n: Number(item[2]) + 1 } }, s, c) : errorText(path, m, s, c);
  }
  return texts;
}

/** The change one Save button sends, and the field errors that block it (empty when it can go to confirm). */
export function checkSetting(s: TextSetting, value: (path: string) => string, c: AdminConfig): { change: Change; errors: Record<string, Msg> } {
  switch (s) {
    case 'maintenance_message': {
      const v = value(s);
      const e = validateMaintenance(v, c.maintenance_message_max_chars, c.maintenance_message_forbidden_pattern);
      return { change: { key: s, value: v.trim() }, errors: e ? { [s]: e } : {} };
    }
    case 'min_app_version': {
      const v = value(s);
      const e = validateMinVersion(v, c.min_app_version_pattern);
      return { change: { key: s, value: v.trim() }, errors: e ? { [s]: e } : {} };
    }
    case 'client_names': {
      const names = { mobile: value('client_names.mobile').trim(), admin: value('client_names.admin').trim() };
      return { change: { key: s, value: names }, errors: validateClientNames(names, c.client_name_max_chars, c.client_name_pattern) };
    }
    case 'sandbox_purchase_accounts': {
      const ids = splitIds(value(SANDBOX_PATH));
      return { change: { key: s, value: ids }, errors: validateSandboxAccounts(ids, c.sandbox_purchase_accounts_max) };
    }
    case 'grievance_contact': {
      const contact = Object.fromEntries(GRIEVANCE_FIELDS.map((f) => [f.key, value(grievancePath(f.key)).trim()])) as unknown as GrievanceContact;
      return { change: { key: s, value: contact }, errors: validateGrievanceContact(contact, c.maintenance_message_forbidden_pattern) };
    }
    default: {
      const next = numberSettingFrom(s, value, c);
      return { change: { key: s, value: next } as Change, errors: validateNumberSetting(s, next, c.limits_ranges) };
    }
  }
}

export interface ConfirmCopy { title: string; body: string; warning?: string; confirm: string; toast: string; icon: 'toggle_on' | 'toggle_off' | 'check' }

/** `saved` is the config before the change (lowering a workout limit or an own-items limit adds a warning). */
export function confirmCopy(c: Change, saved: AdminConfig): ConfirmCopy {
  const setting = configLabel(c.key);
  const saveCopy = (body: string, warning?: string): ConfirmCopy => ({ title: t('config.confirm_title', { setting }), body, warning, confirm: t('config.confirm'), toast: t('config.toast_saved'), icon: 'check' });
  switch (c.key) {
    case 'min_app_version': return saveCopy(t('config.confirm_min_version_body', { version: c.value }));
    case 'maintenance_message': return saveCopy(t(c.value ? 'config.confirm_maintenance_body' : 'config.confirm_maintenance_clear_body'));
    case 'client_names': return saveCopy(t('config.confirm_names_body'));
    case 'limits':
      return saveCopy(t('config.confirm_limits_body'), lowersWorkoutLimit(saved.values.limits, c.value) ? t('config.limits_lowered_warning') : undefined);
    case 'image_sizes': return saveCopy(t('config.confirm_image_sizes_body'));
    case 'plans': return saveCopy(t(c.value.limits_enabled ? 'config.confirm_plans_body' : 'config.confirm_plans_off_body'));
    case 'uploads': return saveCopy(t('config.confirm_uploads_body'));
    case 'coach': return saveCopy(t('config.confirm_coach_body'));
    case 'sandbox_purchase_accounts': return saveCopy(t('config.confirm_sandbox_body'));
    case 'retention': return saveCopy(t('config.confirm_retention_body'));
    case 'own_items':
      return saveCopy(t('config.confirm_own_items_body'), lowersOwnItems(saved.values.own_items, c.value) ? t('config.own_items_lowered_warning') : undefined);
    case 'grievance_contact': return saveCopy(t('config.confirm_grievance_body'));
  }
  const on = c.value;
  return {
    title: t(on ? 'config.turn_on_title' : 'config.turn_off_title', { setting }),
    body: t('config.confirm_flag_body', { setting, value: t(on ? 'config.on' : 'config.off').toLowerCase() }),
    confirm: t(on ? 'config.turn_on' : 'config.turn_off'),
    toast: t(on ? 'config.toast_flag_on' : 'config.toast_flag_off', { setting }),
    icon: on ? 'toggle_on' : 'toggle_off',
  };
}
