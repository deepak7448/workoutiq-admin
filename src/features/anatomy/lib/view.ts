/* Display helpers for the anatomy screens (pure: copy + domain rules, no React). */
import { t, tn } from '@/shared/copy';
import { EXPLORE_STRINGS } from '@/shared/data/copy';
import type { CheckState, GlbUploadResult } from '@/shared/lib/api/types';
import { sideOfMesh, type LostMuscle, type VersionDiff } from '@/shared/lib/domain/anatomy';
import type { ModelVersion, VersionStatus } from '@/shared/types/admin';
import type { BodyModel, Id } from '@/shared/types/data';

export type NameOf = (id: Id) => string;

export const modelLabel = (m: BodyModel) => t(m === 'male' ? 'anatomy.model_male' : 'anatomy.model_female');
export const modelPickLabel = () => EXPLORE_STRINGS.model_label ?? '';
export const layerColLabel = () => EXPLORE_STRINGS.layer_label ?? '';
export const layerLabel = (l: 'superficial' | 'deep') => (l === 'deep' ? EXPLORE_STRINGS.layer_deep : EXPLORE_STRINGS.layer_surface) ?? l;

const VER_LABEL = {
  current: 'anatomy.ver_live', draft: 'anatomy.ver_draft', previous: 'anatomy.ver_previous', rolled_back: 'anatomy.ver_rolled_back',
} as const;
export const verLabel = (v: Pick<ModelVersion, 'version' | 'status'>) => t(VER_LABEL[v.status], { version: v.version });

export const STATUS_TAG: Record<VersionStatus, { key: 'anatomy.status_current' | 'anatomy.status_draft' | 'anatomy.status_previous' | 'anatomy.status_rolled_back'; icon: 'radio_button_checked' | 'edit_note' | 'history' | 'undo'; ok?: boolean }> = {
  current: { key: 'anatomy.status_current', icon: 'radio_button_checked', ok: true },
  draft: { key: 'anatomy.status_draft', icon: 'edit_note' },
  previous: { key: 'anatomy.status_previous', icon: 'history' },
  rolled_back: { key: 'anatomy.status_rolled_back', icon: 'undo' },
};

/** "Trapezius (trapezius__l); Gastrocnemius (gastrocnemius__r)" */
export const lostList = (arr: LostMuscle[], name: NameOf) =>
  arr.map((l) => t('anatomy.lost_item', { name: name(l.id), list: l.names.join(', ') })).join('; ');

/** What users will see when a muscle publishes without some of its meshes. */
export function partialBody(l: LostMuscle, version: number, name: NameOf): string {
  const ks = [...new Set(l.kept.map(sideOfMesh))];
  const ls = [...new Set(l.names.map(sideOfMesh))];
  const one = ks.length === 1 && ks[0] && ls.length === 1 && ls[0] && ks[0] !== ls[0];
  const first = one
    ? t('anatomy.lost_partial_body_side', { name: name(l.id), side: t(ks[0] === 'left' ? 'anatomy.side_word_left' : 'anatomy.side_word_right'), version })
    : t('anatomy.lost_partial_body_kept', { name: name(l.id), kept: l.kept.join(', '), version });
  return `${first} ${t('anatomy.lost_partial_body_later')}`;
}

export function checkText(st: CheckState, custom?: string): string {
  if (custom) return custom;
  return t(st === 'ok' ? 'anatomy.check_passed' : st === 'bad' ? 'anatomy.check_failed' : 'anatomy.check_not_run');
}

export type ResultKind = 'valid' | 'review' | 'failed';
export type MeshResultIcon = 'cancel' | 'warning' | 'remove_circle' | 'check_circle' | 'add_circle';
export interface MeshResultRow { name: string; icon: MeshResultIcon; tone: 'ok' | 'bad' | 'na'; text: string }
export interface GlbResultView {
  kind: ResultKind;
  title: string;
  body: string;
  checks: { label: string; state: CheckState; text: string }[];
  errors: string[];
  infos: { icon: 'warning' | 'add_circle' | 'remove_circle'; text: string }[];
  meshRows: MeshResultRow[];
  /** Offer Review draft (a draft with muscles that need a decision). */
  review: boolean;
}

/** The upload result panel. While the draft exists, `diff` / `draftMapping` follow it (mapped new meshes stop saying
    "not mapped yet", decisions update); otherwise the result's own diff. */
export function glbResultView(r: GlbUploadResult, maxMb: number, name: NameOf, live?: { diff: VersionDiff; mapping: Record<Id, string[]> }): GlbResultView {
  const dd = live?.diff ?? r.diff;
  const owner = new Map<string, Id>();
  if (live) for (const [id, ns] of Object.entries(live.mapping)) for (const n of ns) owner.set(n, id);
  const errors: string[] = [];
  if (r.wrongType) errors.push(t('anatomy.error_wrong_type'));
  if (r.tooBig) errors.push(t('anatomy.error_too_big', { size_mb: r.file.size_mb, max_mb: maxMb }));
  if (r.duplicates?.length) errors.push(t('anatomy.error_duplicate_meshes', { list: r.duplicates.join(', ') }));
  const infos: GlbResultView['infos'] = [];
  const meshRows: MeshResultRow[] = (r.duplicates ?? []).map((n) => ({ name: n, icon: 'cancel', tone: 'bad', text: t('anatomy.mesh_duplicate') }));
  if (dd) {
    const addedFree = dd.added.filter((n) => !owner.has(n));
    if (dd.lost.length) infos.push({ icon: 'warning', text: tn('anatomy.diff_lost', dd.lost.length, { list: lostList(dd.lost, name) }) });
    if (addedFree.length) infos.push({ icon: 'add_circle', text: tn('anatomy.diff_new', addedFree.length, { list: addedFree.join(', ') }) });
    if (dd.removedUnmapped.length) infos.push({ icon: 'remove_circle', text: tn('anatomy.diff_removed_unmapped', dd.removedUnmapped.length, { list: dd.removedUnmapped.join(', ') }) });
    for (const l of dd.lost) for (const n of l.names) meshRows.push({ name: n, icon: 'warning', tone: 'na', text: t('anatomy.mesh_removed_mapped', { name: name(l.id) }) });
    for (const n of dd.removedUnmapped) meshRows.push({ name: n, icon: 'remove_circle', tone: 'na', text: t('anatomy.mesh_removed') });
    for (const n of dd.added) {
      const o = owner.get(n);
      meshRows.push(o ? { name: n, icon: 'check_circle', tone: 'ok', text: t('anatomy.mesh_new_mapped', { name: name(o) }) } : { name: n, icon: 'add_circle', tone: 'na', text: t('anatomy.mesh_new') });
    }
  }
  const changes = !!dd && (dd.added.length > 0 || dd.removed.length > 0);
  const kind: ResultKind = !r.ok ? 'failed' : changes ? 'review' : 'valid';
  const needs = dd?.needs.length ?? 0;
  const c = r.checks;
  return {
    kind,
    title: t(kind === 'failed' ? 'anatomy.result_failed_title' : kind === 'review' ? 'anatomy.result_review_title' : 'anatomy.result_valid_title'),
    body: !r.ok ? t('anatomy.result_failed_body') : needs ? tn('anatomy.result_draft_needs', needs, { version: r.version ?? '' }) : t('anatomy.result_valid_body', { version: r.version ?? '' }),
    checks: [
      { label: t('anatomy.check_type'), state: c.type, text: checkText(c.type) },
      { label: t('anatomy.check_size'), state: c.size, text: checkText(c.size) },
      { label: t('anatomy.check_unique'), state: c.unique, text: checkText(c.unique) },
      {
        label: t('anatomy.check_compare', { version: r.liveVersion }), state: c.compare,
        text: checkText(c.compare, c.compare === 'info' ? t('anatomy.check_changes_found') : c.compare === 'ok' ? t('anatomy.check_no_changes') : undefined),
      },
    ],
    errors,
    infos,
    meshRows,
    review: r.ok && r.version != null && needs > 0,
  };
}
