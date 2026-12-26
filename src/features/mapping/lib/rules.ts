/* Exercise <-> muscle mapping rules for the editor (the API runs validateMapping again on save). Pure. A muscle is
   known when the 3D body's manifest has it: muscle ids are the contract with the meshes, never typed. */
import { t } from '@/shared/copy';
import { BODY_NAMES, muscleName } from '@/shared/anatomy/body';
import type { MappingInput } from '@/shared/lib/domain/content';
import type { MappingRole } from '@/shared/types/data';

export const ROLES: MappingRole[] = ['primary', 'secondary'];
export const addPickerId = (role: MappingRole) => `map-add-${role}`;
/** A role's name (section title, list heading) and its legend swatch class (styles/preview.css). */
export const roleLabel = (role: MappingRole) => t(role === 'primary' ? 'mapping.primary_label' : 'mapping.secondary_label');
/** No muscles, one shared array: a new [] each render would re-apply the preview's highlight. */
export const NO_MUSCLES: string[] = [];

/** Why a muscle can't be added to a role, or null when it can (adding one that is already there is a no-op). */
export function addError(d: MappingInput, role: MappingRole, id: string): string | null {
  if (!BODY_NAMES.has(id)) return t('mapping.rule_unknown_muscle');
  if (role === 'secondary' && d.primary.includes(id)) return t('mapping.rule_overlap_named', { name: muscleName(id) });
  if (role === 'primary' && d.secondary.includes(id)) return t('mapping.rule_no_overlap');
  return null;
}

/** Errors before a save: at least one primary, no muscle in both lists, only known muscles. */
export function saveErrors(d: MappingInput): Partial<Record<MappingRole, string>> {
  const er: Partial<Record<MappingRole, string>> = {};
  if (!d.primary.length) er.primary = t('mapping.rule_primary_required');
  if (d.secondary.some((id) => d.primary.includes(id))) er.secondary = t('mapping.rule_no_overlap');
  if ([...d.primary, ...d.secondary].some((id) => !BODY_NAMES.has(id))) er.primary = t('mapping.rule_unknown_muscle');
  return er;
}
