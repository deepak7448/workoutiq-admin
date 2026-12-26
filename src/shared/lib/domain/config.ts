/* App config rules (pure). Own module so the App config screen doesn't pull in every content rule
   (content.ts re-exports these for existing callers). The form uses the same checks as the server, and they answer
   like the server (API.md §3): field paths ('client_names.admin', 'limits.workout.max_kg') and the server's field
   keys (errors.too_long {max}, errors.too_small {min}, errors.too_large {max}, errors.field_required,
   errors.field_invalid). The config screen turns those into its own wording (features/config/lib/config.ts). */
import type { Msg } from '@/shared/lib/api/errors';
import type { ClientNames, CoachLimits, GrievanceContact, ImageSizes, LimitRanges, Limits, OwnItems, Plans, ProgressRange, Range, Retention, UploadLimits, Uploads } from '@/shared/types/data';

/** The progress ranges a plan can offer (API.md §20 Plans: week|month|year; a fixed enum, not a config value). */
export const PROGRESS_RANGES: readonly ProgressRange[] = ['week', 'month', 'year'];

/** `forbidden` is app_config.maintenance_message_forbidden_pattern: a match anywhere is refused (control characters
    except line breaks, separators, bidi controls). */
export function validateMaintenance(v: string, max: number, forbidden: string): Msg | null {
  if (v.length > max) return { key: 'errors.too_long', params: { max } };
  if (new RegExp(forbidden, 'u').test(v)) return { key: 'errors.field_invalid' };
  return null;
}
export function validateMinVersion(v: string, pattern: string): Msg | null {
  return new RegExp(pattern).test(v.trim()) ? null : { key: 'errors.field_invalid' };
}

function validateClientName(v: string, max: number, allowed: RegExp): Msg | null {
  const name = v.trim();
  if (!name) return { key: 'errors.field_required' };
  if (name.length > max) return { key: 'errors.too_long', params: { max } };
  if (!allowed.test(name)) return { key: 'errors.field_invalid' };
  return null;
}

/** `pattern` is app_config.client_name_pattern (a Unicode allow-list). */
export function validateClientNames(names: ClientNames, max: number, pattern: string): Record<string, Msg> {
  const allowed = new RegExp(pattern, 'u');
  const errors: Record<string, Msg> = {};
  for (const k of ['mobile', 'admin'] as const) {
    const e = validateClientName(typeof names[k] === 'string' ? names[k] : '', max, allowed);
    if (e) errors[`client_names.${k}`] = e;
  }
  return errors;
}

const REQUIRED: Msg = { key: 'errors.field_required' };
const INVALID: Msg = { key: 'errors.field_invalid' };
// A JSON object: the server refuses a list or null where it expects one.
const isObject = (v: unknown): v is object => typeof v === 'object' && v !== null && !Array.isArray(v);

function validateNumber(v: unknown, range: Range): Msg | null {
  if (v === undefined) return REQUIRED;
  if (typeof v !== 'number' || !Number.isInteger(v)) return INVALID;
  if (v < range.min) return { key: 'errors.too_small', params: { min: range.min } };
  if (v > range.max) return { key: 'errors.too_large', params: { max: range.max } };
  return null;
}

/** Each number in `values` that `ranges` names, checked against its range; paths are `${prefix}.${key}`. Like the
    server, a missing group is one error on the group's path. */
function validateNumbers(prefix: string, values: unknown, ranges: Record<string, Range>): Record<string, Msg> {
  if (values === undefined) return { [prefix]: REQUIRED };
  if (!isObject(values)) return { [prefix]: INVALID };
  const errors: Record<string, Msg> = {};
  for (const [key, range] of Object.entries(ranges)) {
    const e = validateNumber((values as Record<string, unknown>)[key], range);
    if (e) errors[`${prefix}.${key}`] = e;
  }
  return errors;
}

function validateLimits(limits: Limits, ranges: LimitRanges): Record<string, Msg> {
  return {
    ...validateNumbers('limits.workout', limits.workout, ranges.workout),
    ...validateNumbers('limits.daily', limits.daily, ranges.daily),
  };
}

/** Like the server: a thumbnail must be smaller than the photo (checked once both are in range). */
function validateImageSizes(sizes: ImageSizes, ranges: LimitRanges): Record<string, Msg> {
  const errors = validateNumbers('image_sizes', sizes, ranges.image_sizes);
  const bothValid = !errors['image_sizes.photo_max_side'] && !errors['image_sizes.thumb_side'];
  if (bothValid && sizes.thumb_side >= sizes.photo_max_side) {
    errors['image_sizes.thumb_side'] = { key: 'errors.too_large', params: { max: sizes.photo_max_side - 1 } };
  }
  return errors;
}

/** The free ranges like the server: missing is required; not a list, empty or repeated is invalid on the list; an
    unknown range is invalid on its item (`plans.free_progress_ranges[1]`). */
function validateRanges(picked: unknown): Record<string, Msg> {
  const path = 'plans.free_progress_ranges';
  if (picked === undefined) return { [path]: REQUIRED };
  if (!Array.isArray(picked)) return { [path]: INVALID };
  const errors: Record<string, Msg> = {};
  picked.forEach((r, i) => {
    if (!PROGRESS_RANGES.includes(r)) errors[`${path}[${i}]`] = INVALID;
  });
  if (Object.keys(errors).length) return errors;
  if (picked.length === 0 || new Set(picked).size !== picked.length) return { [path]: INVALID };
  return {};
}

function validateLimitsEnabled(on: unknown): Record<string, Msg> {
  if (typeof on === 'boolean') return {};
  return { 'plans.limits_enabled': on === undefined ? REQUIRED : INVALID };
}

function validatePlans(plans: Plans, ranges: LimitRanges): Record<string, Msg> {
  return { ...validateLimitsEnabled(plans.limits_enabled), ...validateNumbers('plans', plans, ranges.plans), ...validateRanges(plans.free_progress_ranges) };
}

function validateUploads(uploads: Uploads, ranges: LimitRanges): Record<string, Msg> {
  return validateNumbers('uploads', uploads, ranges.uploads);
}

function validateCoach(coach: CoachLimits, ranges: LimitRanges): Record<string, Msg> {
  return validateNumbers('coach', coach, ranges.coach);
}

function validateRetention(retention: Retention, ranges: LimitRanges): Record<string, Msg> {
  return validateNumbers('retention', retention, ranges.retention);
}

function validateOwnItems(ownItems: OwnItems, ranges: LimitRanges): Record<string, Msg> {
  return validateNumbers('own_items', ownItems, ranges.own_items);
}

// The settings made of numbers checked against limits_ranges (plans also holds its on/off switch and range list).
const NUMBER_SETTING_RULES = {
  limits: validateLimits, image_sizes: validateImageSizes, plans: validatePlans, uploads: validateUploads, coach: validateCoach,
  retention: validateRetention, own_items: validateOwnItems,
};
export type NumberSetting = keyof typeof NUMBER_SETTING_RULES;
export const isNumberSetting = (k: string): k is NumberSetting => k in NUMBER_SETTING_RULES;

/** The whole value of a number setting checked like the server does. `value` is untrusted (it can come from a
    caller), so anything that isn't an object is invalid as a whole. */
export function validateNumberSetting(key: NumberSetting, value: unknown, ranges: LimitRanges): Record<string, Msg> {
  if (!isObject(value)) return { [key]: INVALID };
  const rule = NUMBER_SETTING_RULES[key] as (v: unknown, r: LimitRanges) => Record<string, Msg>;
  return rule(value, ranges);
}

export const SANDBOX_PATH = 'sandbox_purchase_accounts';
// The server's USER_ID_PATTERN (schemas/meta.py): lowercase with hyphens, so an id compares equal to str(user.id).
const USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The test purchase accounts like the server: each item must be a user id (invalid on the item,
    `sandbox_purchase_accounts[2]`); only then are more than `max` (invalid {max}) or repeats (invalid) refused on the
    list. `ids` is untrusted (it can come from any caller). */
export function validateSandboxAccounts(ids: unknown, max: number): Record<string, Msg> {
  if (!Array.isArray(ids)) return { [SANDBOX_PATH]: INVALID };
  const errors: Record<string, Msg> = {};
  ids.forEach((id, i) => {
    if (typeof id !== 'string' || !USER_ID.test(id)) errors[`${SANDBOX_PATH}[${i}]`] = INVALID;
  });
  if (Object.keys(errors).length) return errors;
  if (ids.length > max) return { [SANDBOX_PATH]: { key: 'errors.field_invalid', params: { max } } };
  if (new Set(ids).size !== ids.length) return { [SANDBOX_PATH]: INVALID };
  return {};
}

/** True when any workout limit goes down: workouts already saved offline above it will be refused at sync.
    Daily caps don't matter here (they only count new uploads). */
export function lowersWorkoutLimit(before: Limits, after: Limits): boolean {
  return (Object.keys(before.workout) as (keyof Limits['workout'])[]).some((k) => after.workout[k] < before.workout[k]);
}

/** True when either own-items limit goes down (people over it keep theirs; only new ones are refused). */
export function lowersOwnItems(before: OwnItems, after: OwnItems): boolean {
  return after.max_foods < before.max_foods || after.max_exercises < before.max_exercises;
}

/** The media checks in force: upload_limits gives the file types; the admin's `uploads` setting gives the sizes, the
    image's shorter side and the video length (like the server, which checks uploads against the setting). */
export function uploadLimitsFrom(base: UploadLimits, uploads: Uploads): UploadLimits {
  return {
    image: { ...base.image, max_mb: uploads.image_max_mb, min_px: uploads.image_min_px },
    video: { ...base.video, max_mb: uploads.video_max_mb, max_seconds: uploads.video_max_s },
  };
}

export const GRIEVANCE_PATH = 'grievance_contact';
const NAME_MAX = 80;
const EMAIL_MAX = 254;
// Like the server (schemas/meta.py): zero-width characters and direction marks could hide or split a word.
const INVISIBLE = /[\u200b-\u200f]/;
const NOTICE_VERSION = /^[A-Za-z0-9._-]{1,20}$/;
// A light check only: the server normalises and checks the address itself.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateEmail(v: string): Msg | null {
  if (!v.trim()) return REQUIRED;
  if (v.length > EMAIL_MAX) return { key: 'errors.too_long', params: { max: EMAIL_MAX } };
  return EMAIL.test(v.trim()) ? null : INVALID;
}

/** The privacy (grievance) contact like the server (DPDP; D-11): a one-line plain name (no markup, no link, nothing
    hidden; `forbidden` is the maintenance pattern), two emails and an ASCII notice version. It can't be cleared once
    set, so every field is required. `value` is untrusted (it can come from any caller). */
export function validateGrievanceContact(value: unknown, forbidden: string): Record<string, Msg> {
  if (!isObject(value)) return { [GRIEVANCE_PATH]: value == null ? REQUIRED : INVALID };
  const c = value as Partial<Record<keyof GrievanceContact, unknown>>;
  const text = (k: keyof GrievanceContact) => (typeof c[k] === 'string' ? (c[k] as string) : '');
  const errors: Record<string, Msg> = {};
  const name = text('officer_name');
  if (!name.trim()) errors[`${GRIEVANCE_PATH}.officer_name`] = REQUIRED;
  else if (name.length > NAME_MAX) errors[`${GRIEVANCE_PATH}.officer_name`] = { key: 'errors.too_long', params: { max: NAME_MAX } };
  else if (/[\n<>]|:\/\//.test(name) || INVISIBLE.test(name) || new RegExp(forbidden, 'u').test(name)) errors[`${GRIEVANCE_PATH}.officer_name`] = INVALID;
  for (const k of ['email', 'breach_contact_email'] as const) {
    const e = validateEmail(text(k));
    if (e) errors[`${GRIEVANCE_PATH}.${k}`] = e;
  }
  const version = text('privacy_notice_version');
  if (!version) errors[`${GRIEVANCE_PATH}.privacy_notice_version`] = REQUIRED;
  else if (!NOTICE_VERSION.test(version)) errors[`${GRIEVANCE_PATH}.privacy_notice_version`] = INVALID;
  return errors;
}
