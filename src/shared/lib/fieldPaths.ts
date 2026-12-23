/* Field paths in the API's one style (API.md §2), used by the validators, the forms and the server's 422 `fields`:
   'name', 'movement_steps[2]', 'routines[0].exercises[1].sets', 'portions[1].grams'. */

/** fieldPath('routines', 0, 'exercises', 1, 'sets') -> 'routines[0].exercises[1].sets'. */
export function fieldPath(...parts: (string | number)[]): string {
  return parts.reduce<string>((path, p) => (typeof p === 'number' ? `${path}[${p}]` : path ? `${path}.${p}` : p), '');
}

/** The element id of a field: 'routines[0].name' -> 'f-routines-0-name'. */
export const fieldId = (path: string) => `f-${path.replace(/[[\].]+/g, '-').replace(/-$/, '')}`;

/** Is `path` the field `name` or inside it ('safety', 'safety[1]', 'routines[0].name' is under 'routines')? */
export const isUnder = (path: string, name: string) => path === name || path.startsWith(`${name}[`) || path.startsWith(`${name}.`);

/** Item errors of a list field: {'safety[1]': text} -> {1: text}. */
export function itemErrors(errors: Record<string, string>, name: string): Record<number, string> {
  const out: Record<number, string> = {};
  const rx = new RegExp(`^${name}\\[(\\d+)\\]$`);
  for (const [k, v] of Object.entries(errors)) {
    const m = rx.exec(k);
    if (m) out[Number(m[1])] = v;
  }
  return out;
}
