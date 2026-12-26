/* TEST-ONLY fake backend handlers: the exercise list's summary and CSV import, and the CSV writing export uses
   (API.md §19 "List summaries", "Exercises CSV"), with the server's rules and refusals. See server.ts. */
import { exerciseToInput, validateExercise, type ExerciseInput, type FieldErrors } from '@/shared/lib/domain/content';
import { ApiError } from '@/shared/lib/api/errors';
import { refusedKey } from '@/shared/lib/api/refusals';
import { type AdminApi, type ImportCounts, type ImportPreview, type ImportRow } from '@/shared/lib/api/types';
import type { AdminExercise } from '@/shared/types/admin';
import { simulateRequest } from './connection';
import { TODAY } from './data';
import { getDb } from './store';
import { newId } from './rules';
import { pendingMedia } from './seed';
import { caller } from './session';
import { cleanExercise, conflict, guard, invalid, notFound, read, write } from './core';

export const MAX_ROWS = 1000;
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const WRITABLE = ['name', 'slug', 'category', 'description', 'difficulty', 'exercise_type', 'equipment_ids', 'equipment_match', 'unlisted_equipment',
  'starting_position', 'movement_steps', 'breathing', 'common_mistakes', 'safety', 'recommended_sets', 'recommended_reps', 'recommended_rest'] as const;
const COLUMNS = ['id', ...WRITABLE];
const READ_ONLY = ['status', 'primary_muscles', 'secondary_muscles', 'image', 'video', 'updated'];
export const ALL_COLUMNS = [...COLUMNS, ...READ_ONLY];
const LISTS = new Set(['equipment_ids', 'movement_steps', 'common_mistakes', 'safety', 'primary_muscles', 'secondary_muscles']);
const FORMULA = /^[=+\-@\t\r]/;

// as the client words a refused file (shared/lib/api/http/api.ts previewImport)
const refused = (code: string) => new ApiError('validation', { code, message: { key: refusedKey('csv', code) } });
const rowsField = (key: 'errors.field_required' | 'errors.too_large') => invalid({ rows: key === 'errors.too_large' ? { key, params: { max: MAX_ROWS } } : { key } });

// ---- CSV (RFC 4180, as the server writes and reads it) ------------------------------------------------------------
const quote = (v: string) => {
  const safe = FORMULA.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
export const toCsv = (records: string[][]) => records.map((r) => r.map(quote).join(',')).join('\r\n') + '\r\n';

/** Records of the text; null when a quote never closes. */
function parseCsv(text: string): string[][] | null {
  const out: string[][] = [];
  let rec: string[] = [], cell = '', quoted = false, i = 0;
  while (i < text.length) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i += 2; continue; }
      if (c === '"') { quoted = false; i += 1; continue; }
      cell += c; i += 1; continue;
    }
    if (c === '"') quoted = true;
    else if (c === ',') { rec.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i += 1;
      rec.push(cell); out.push(rec); rec = []; cell = '';
    } else cell += c;
    i += 1;
  }
  if (quoted) return null;
  if (cell || rec.length) { rec.push(cell); out.push(rec); }
  return out.filter((r) => r.some((v) => v.trim()));
}

export function exportRecord(db: ReturnType<typeof getDb>, e: AdminExercise): string[] {
  const input = exerciseToInput(e);
  const muscles = (role: string) => db.exm.filter((m) => m.exercise_id === e.id && m.role === role).map((m) => m.muscle_id).join('\n');
  const media = db.media[e.id] ?? pendingMedia();
  return [
    e.id, ...WRITABLE.map((k) => { const v = input[k]; return Array.isArray(v) ? v.join('\n') : String(v ?? ''); }),
    e.status, muscles('primary'), muscles('secondary'), media.image.status, media.video.status, e.updated ?? '',
  ];
}

// ---- import -------------------------------------------------------------------------------------------------------
interface Line { row: number; id: string | null; name: string; input: ExerciseInput | null; fields: FieldErrors }
interface Outcome { line: Line; action: ImportRow['action']; fields: FieldErrors; version: string | null }

function linesOf(file: string): Line[] {
  if (new TextEncoder().encode(file).length > MAX_FILE_BYTES) throw refused('file_too_large');
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(file) || file.startsWith('%PDF') || file.startsWith('PK')) throw refused('file_type_not_allowed');
  if (/<script|MZ\u0090/i.test(file)) throw refused('file_has_hidden_content');
  const records = parseCsv(file.replace(/^\ufeff/, ''));
  if (!records) throw refused('file_unreadable');
  if (!records.length) throw rowsField('errors.field_required');
  const header = records[0].map((h) => h.trim());
  const problems: FieldErrors = {};
  for (const name of COLUMNS) if (!header.includes(name)) problems[`columns.${name}`] = { key: 'errors.field_required' };
  header.forEach((name, n) => { if (!ALL_COLUMNS.includes(name) || header.indexOf(name) !== n) problems[`columns[${n}]`] = { key: 'errors.field_invalid' }; });
  if (Object.keys(problems).length) throw invalid(problems);
  const body = records.slice(1);
  if (!body.length) throw rowsField('errors.field_required');
  if (body.length > MAX_ROWS) throw rowsField('errors.too_large');
  return body.map((rec, n): Line => {
    const row = n + 2;
    if (rec.length !== header.length) return { row, id: null, name: '', input: null, fields: { row: { key: 'errors.field_invalid' } } };
    const cell = (k: string) => { const v = rec[header.indexOf(k)]; return v.startsWith("'") && FORMULA.test(v.slice(1)) ? v.slice(1) : v; };
    const input = Object.fromEntries(WRITABLE.map((k) => [k, LISTS.has(k) ? (cell(k) ? cell(k).split('\n') : []) : cell(k)])) as unknown as ExerciseInput;
    return { row, id: cell('id').trim() || null, name: cell('name').trim(), input, fields: {} };
  });
}

/** Each line as the single create / update would take it; later lines see earlier ones (a name used twice). */
function outcomes(lines: Line[]): Outcome[] {
  const db = getDb();
  const others: Pick<AdminExercise, 'id' | 'name' | 'slug'>[] = db.exercises.map((e) => ({ id: e.id, name: e.name, slug: e.slug }));
  const seenIds = new Set<string>();
  return lines.map((line) => {
    if (!line.input) return { line, action: 'error', fields: line.fields, version: null };
    const current = line.id ? db.exercises.find((e) => e.id === line.id) : undefined;
    if (line.id && (!current || seenIds.has(line.id))) return { line, action: 'error', fields: { id: { key: 'errors.field_invalid' } }, version: null };
    if (line.id) seenIds.add(line.id);
    const fields = validateExercise(line.input, others, line.id, current?.status === 'published');
    if (Object.keys(fields).length) return { line, action: 'error', fields, version: null };
    const version = current ? JSON.stringify(current) : null;
    if (current) {
      const same = JSON.stringify(exerciseToInput({ ...current, ...cleanExercise(line.input, current.status === 'published') })) === JSON.stringify(exerciseToInput(current));
      Object.assign(others.find((o) => o.id === current.id)!, { name: line.input.name, slug: line.input.slug });
      return { line, action: same ? 'unchanged' : 'update', fields: {}, version };
    }
    others.push({ id: `new_${line.row}`, name: line.input.name, slug: line.input.slug });
    return { line, action: 'create', fields: {}, version };
  });
}

const countsOf = (all: Outcome[]): ImportCounts => ({
  create: all.filter((o) => o.action === 'create').length, update: all.filter((o) => o.action === 'update').length,
  unchanged: all.filter((o) => o.action === 'unchanged').length, error: all.filter((o) => o.action === 'error').length,
});

/** Previews that can be applied: once, by the staff member who asked (the server keeps them 15 minutes). */
const previews = new Map<string, { staff: string; lines: Line[]; expect: string }>();
let tokens = 0;
const expectOf = (all: Outcome[]) => JSON.stringify(all.map((o) => [o.action, o.version]));

/** The template's example new row (the sample file's Kettlebell floor press; read-only columns empty). */
const TEMPLATE_ROW: Record<string, string> = {
  id: '', name: 'Kettlebell floor press', slug: 'kettlebell-floor-press', category: 'chest', difficulty: 'beginner', exercise_type: 'compound',
  equipment_ids: 'kettlebells', equipment_match: 'all', recommended_sets: '3', recommended_reps: '8–12', recommended_rest: '60–90 s',
  movement_steps: 'Press both kettlebells up until your arms are straight.\nLower them slowly until your upper arms touch the floor.',
};

export const exerciseToolsApi: Pick<AdminApi['exercises'], 'summary' | 'importTemplate' | 'importPreview' | 'importApply'> = {
  summary: (o) => read('exercises', o, ({ db }) => {
    const media = (id: string) => db.media[id] ?? pendingMedia();
    return {
      total: db.exercises.length,
      published: db.exercises.filter((e) => e.status === 'published').length,
      draft: db.exercises.filter((e) => e.status === 'draft').length,
      media_pending: db.exercises.filter((e) => media(e.id).image.status !== 'ready' && media(e.id).video.status !== 'ready').length,
    };
  }),

  async importTemplate(o) {
    await simulateRequest(o?.signal);
    guard(caller(getDb()).role, 'exercises', 'create');
    return new Blob([toCsv([ALL_COLUMNS, ALL_COLUMNS.map((c) => TEMPLATE_ROW[c] ?? '')])], { type: 'text/csv' });
  },

  async importPreview(file, o) {
    await simulateRequest(o?.signal);
    const db = getDb();
    const me = caller(db);
    guard(me.role, 'exercises', 'create');
    guard(me.role, 'exercises', 'edit');
    const lines = linesOf(await file.text());
    const all = outcomes(lines);
    const counts = countsOf(all);
    const rows: ImportRow[] = all.map((x) => ({ row: x.line.row, id: x.line.id, name: x.line.name, action: x.action, fields: x.fields }));
    if (counts.error) return { token: null, expires_at: null, counts, rows } satisfies ImportPreview;
    const token = `tok_${++tokens}`;
    previews.set(token, { staff: me.userId, lines, expect: expectOf(all) });
    return { token, expires_at: new Date(Date.now() + 15 * 60_000).toISOString(), counts, rows };
  },

  importApply: (token, o) => write('exercises', 'create', o, ({ db, me, audit }) => {
    guard(me.role, 'exercises', 'edit');
    const saved = previews.get(token);
    previews.delete(token);
    if (!saved || saved.staff !== me.userId) throw notFound();
    const all = outcomes(saved.lines);
    if (expectOf(all) !== saved.expect) throw conflict({ key: 'conflict.import_outdated' }, { reason: 'import_outdated' });
    for (const x of all) {
      const input = x.line.input!;
      if (x.action === 'create') {
        const id = newId(input.slug, (k) => db.exercises.some((e) => e.id === k), 'exercise');
        db.exercises.push({ ...cleanExercise(input, false), id, status: 'draft', updated: TODAY, updated_by: me.userId, thumbnail: null, media: pendingMedia(), media_status: 'pending' } as AdminExercise);
        db.media[id] = pendingMedia();
        audit('exercise.create', { type: 'exercise', id });
      } else if (x.action === 'update') {
        const e = db.exercises.find((r) => r.id === x.line.id)!;
        Object.assign(e, cleanExercise(input, e.status === 'published'), { updated: TODAY, updated_by: me.userId });
        audit('exercise.edit', { type: 'exercise', id: e.id });
      }
    }
    return countsOf(all);
  }),
};

