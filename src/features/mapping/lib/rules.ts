/* Exercise <-> muscle mapping rules for the editor (the API runs validateMapping again on save). Pure. */
import { t } from '@/shared/copy';
import type { MappingInput } from '@/shared/lib/domain/content';
import type { Muscle, MuscleGroup } from '@/shared/types/admin';
import type { MappingRole } from '@/shared/types/data';
import type { OptionGroup } from '@/shared/ui/Field';

export const ROLES: MappingRole[] = ['primary', 'secondary'];
export const addSelectId = (role: MappingRole) => `map-add-${role}`;

/** Why a muscle can't be added to a role, or null when it can (adding one that is already there is a no-op). */
export function addError(d: MappingInput, role: MappingRole, id: string, names: Map<string, string>): string | null {
  if (!names.has(id)) return t('mapping.rule_unknown_muscle');
  if (role === 'secondary' && d.primary.includes(id)) return t('mapping.rule_overlap_named', { name: names.get(id) ?? id });
  if (role === 'primary' && d.secondary.includes(id)) return t('mapping.rule_no_overlap');
  return null;
}

/** Errors before a save: at least one primary, no muscle in both lists, only known muscles. */
export function saveErrors(d: MappingInput, names: Map<string, string>): Partial<Record<MappingRole, string>> {
  const er: Partial<Record<MappingRole, string>> = {};
  if (!d.primary.length) er.primary = t('mapping.rule_primary_required');
  if (d.secondary.some((id) => d.primary.includes(id))) er.secondary = t('mapping.rule_no_overlap');
  if ([...d.primary, ...d.secondary].some((id) => !names.has(id))) er.primary = t('mapping.rule_unknown_muscle');
  return er;
}

/** Muscles from the muscle list only, grouped by muscle group, without the ones already in this role. */
export function muscleOptions(muscles: Muscle[], groupsInOrder: MuscleGroup[], exclude: string[]): OptionGroup[] {
  const skip = new Set(exclude);
  const byGroup = new Map<string, { value: string; label: string }[]>();
  for (const m of muscles) {
    if (skip.has(m.id)) continue;
    const list = byGroup.get(m.group);
    const o = { value: m.id, label: m.display_name };
    if (list) list.push(o);
    else byGroup.set(m.group, [o]);
  }
  return groupsInOrder.flatMap((g) => {
    const options = byGroup.get(g.id);
    return options ? [{ label: g.display_name, options }] : [];
  });
}
