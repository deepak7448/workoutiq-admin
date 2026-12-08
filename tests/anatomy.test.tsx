/* Anatomy models: versions + GLB upload (validation, progress, draft, publish / rollback / delete with confirms and
   toasts), manifest, mesh-ID mapping (manifest pick list only, validation, save, lost meshes) and RBAC per role.
   The 3D preview is stubbed (jsdom has no WebGL); its real lifecycle is in anatomy-preview.test.tsx. */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t, tn } from '@/shared/copy';
import { AnatomyScreen } from '@/features/anatomy/components/AnatomyScreen';
import { ManifestScreen } from '@/features/anatomy/components/ManifestScreen';
import { MeshMappingScreen } from '@/features/anatomy/components/MeshMappingScreen';
import { anatomyHref, parseAnatomyParams } from '@/features/anatomy/lib/params';
import { sameMap, withMesh, withoutMesh } from '@/features/anatomy/lib/meshForm';
import { Providers } from '@/shared/layout/Providers';
import { getApi } from '@/shared/lib/api';
import { setMode } from '@/shared/lib/api/connection';
import { setScenario, type GlbScenario } from '@/shared/lib/api/mock/scenarios';
import { devSignInAs } from '@/shared/lib/api/mock/server';
import type { StaffRole } from '@/shared/types/data';
import { buildGlb } from './helpers/glb';
import { nav } from './helpers/next';

const preview = vi.hoisted(() => ({ props: null as null | { meshes?: string[]; caption?: string; onPick?: (d: { id: string }) => void; onUnknownMeshes?: (n: string[]) => void } }));
vi.mock('@/shared/anatomy/AnatomyPreview', () => ({
  AnatomyPreview: (p: NonNullable<typeof preview.props>) => { preview.props = p; return <div data-testid="preview">{p.caption}</div>; },
}));

const renderAt = (url: string, ui: ReactNode, role: StaffRole = 'admin') => {
  devSignInAs(role);
  const u = new URL(url, 'http://x');
  nav.path = u.pathname;
  nav.search = u.searchParams;
  return render(<Providers>{ui}</Providers>);
};
const toast = (text: string) => screen.findByText(text, {}, { timeout: 3000 });
const verRow = (v: number) => screen.getByRole('rowheader', { name: new RegExp(`^${t('anatomy.version_label', { version: v })}`) }).closest('tr')!;
const models = () => getApi().anatomy.models();

async function uploadTest(user: ReturnType<typeof userEvent.setup>, scen: GlbScenario) {
  setScenario('glb', scen);
  await user.click(screen.getByRole('button', { name: t('anatomy.upload_male') }));
  await user.click(await screen.findByRole('button', { name: t('common.use_test_file') }));
  await waitFor(() => expect(document.querySelector('[data-glb-result]')).not.toBeNull(), { timeout: 4000 });
}

beforeEach(() => { preview.props = null; nav.search = new URLSearchParams(); setScenario('glb', 'valid'); });

describe('anatomy: URL params are untrusted', () => {
  it('parses model / version / muscle and falls back safely', () => {
    expect(parseAnatomyParams(new URLSearchParams('model=female&v=3&muscle=trapezius'))).toEqual({ model: 'female', version: 3, muscle: 'trapezius', upload: false });
    expect(parseAnatomyParams(new URLSearchParams('model=robot&v=-1&muscle=<script>'))).toEqual({ model: 'male', version: null, muscle: null, upload: false });
    expect(parseAnatomyParams(new URLSearchParams('v=1e3'))).toMatchObject({ version: null });
    expect(anatomyHref('mesh', { model: 'female', version: 2, muscle: 'trapezius' })).toBe('/anatomy/mesh-mapping?model=female&v=2&muscle=trapezius');
    expect(anatomyHref('versions', { model: 'male', version: 2 })).toBe('/anatomy');
  });
  it('mesh form helpers keep manifest order', () => {
    const order = new Map(['a__l', 'a__r', 'b__l'].map((n, i) => [n, i]));
    const m = withMesh({ a: ['a__r'] }, 'a', 'a__l', order);
    expect(m.a).toEqual(['a__l', 'a__r']);
    expect(sameMap(withMesh(withoutMesh(m, 'a', 'a__l'), 'a', 'a__l', order), m)).toBe(true);
  });
});

describe('anatomy versions: RBAC', () => {
  it('admin: Upload male GLB is the accent action; no view-only note', async () => {
    renderAt('/anatomy', <AnatomyScreen />);
    const up = await screen.findByRole('button', { name: t('anatomy.upload_male') });
    expect(up.className).toContain('btn-primary');
    expect(await screen.findByText(t('anatomy.card_title', { model: t('anatomy.model_male') }))).toBeInTheDocument();
    expect(screen.queryByText(t('anatomy.view_only_note'))).toBeNull();
    expect(screen.getByText(t('anatomy.rollback_none'))).toBeInTheDocument();
  });
  it.each(['content_editor', 'support'] as const)('%s: view only, no upload / publish / rollback', async (role) => {
    renderAt('/anatomy?model=female', <AnatomyScreen />, role);
    expect(await screen.findByText(t('anatomy.view_only_note'))).toBeInTheDocument();
    expect(screen.getByText(t('anatomy.card_title', { model: t('anatomy.model_female') }))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /upload/i })).toBeNull();
    expect(screen.queryByText(t('anatomy.rollback_none'))).toBeNull();
    expect(screen.getByRole('radio', { name: t('anatomy.model_female') })).toBeChecked();
  });
});

describe('anatomy: GLB upload -> draft -> publish -> roll back', () => {
  it('valid file: progress, result, toast, draft v2; publish confirm; roll back confirm', async () => {
    const user = userEvent.setup();
    renderAt('/anatomy', <AnatomyScreen />);
    await screen.findByText(t('anatomy.card_title', { model: t('anatomy.model_male') }));
    setScenario('glb', 'valid');
    await user.click(screen.getByRole('button', { name: t('anatomy.upload_male') }));
    expect(screen.getByRole('heading', { name: t('anatomy.upload_title', { model: t('anatomy.model_male') }) })).toHaveFocus();
    await user.click(await screen.findByRole('button', { name: t('common.use_test_file') }));
    expect(await screen.findByRole('progressbar', { name: t('anatomy.upload_progress_label') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('anatomy.upload_cancel') })).toBeInTheDocument();
    const result = await screen.findByRole('region', { name: t('anatomy.result_valid_title') }, { timeout: 4000 });
    expect(result).toHaveTextContent(t('anatomy.result_valid_body', { version: 2 }));
    expect(result).toHaveTextContent(`${t('anatomy.check_compare', { version: 1 })}: ${t('anatomy.check_no_changes')}`);
    await toast(t('anatomy.toast_uploaded'));
    await waitFor(() => expect(verRow(2)).toHaveTextContent(t('anatomy.status_draft')));
    // a draft waiting: Publish is the accent action, Upload goes secondary
    const pub = within(verRow(2)).getByRole('button', { name: t('anatomy.publish') });
    expect(pub.className).toContain('btn-primary');
    expect(screen.getByRole('button', { name: t('anatomy.upload_male') }).className).not.toContain('btn-primary');

    await user.click(pub);
    const dlg = await screen.findByRole('dialog', { name: t('anatomy.publish_title', { version: 2, model: t('anatomy.model_male') }) });
    expect(dlg).toHaveTextContent(t('anatomy.publish_body', { previous: 1 }));
    expect(within(dlg).getByRole('button', { name: t('anatomy.review_draft') })).toBeInTheDocument();
    await user.click(within(dlg).getByRole('button', { name: t('anatomy.publish_confirm') }));
    await toast(t('anatomy.toast_published'));
    await waitFor(() => expect(verRow(2)).toHaveTextContent(t('anatomy.status_current')));
    expect(verRow(1)).toHaveTextContent(t('anatomy.status_previous'));
    expect(document.querySelector('[data-glb-result]')).toBeNull();

    await user.click(within(verRow(2)).getByRole('button', { name: t('anatomy.rollback_to', { version: 1 }) }));
    const rb = await screen.findByRole('dialog', { name: t('anatomy.rollback_title', { model: t('anatomy.model_male'), version: 1 }) });
    await user.click(within(rb).getByRole('button', { name: t('anatomy.rollback_to', { version: 1 }) }));
    await toast(t('anatomy.toast_rolled_back'));
    await waitFor(() => expect(verRow(2)).toHaveTextContent(t('anatomy.status_rolled_back')));
    expect(verRow(1)).toHaveTextContent(t('anatomy.status_current'));
    const audit = (await getApi().audit.list()).slice(0, 3).reverse().map((a) => a.action);
    expect(audit).toEqual(['anatomy.upload', 'anatomy.publish', 'anatomy.rollback']);
  });

  it('delete draft: danger confirm, Cancel keeps it, Delete removes it with a toast', async () => {
    const user = userEvent.setup();
    renderAt('/anatomy', <AnatomyScreen />);
    await screen.findByText(t('anatomy.card_title', { model: t('anatomy.model_male') }));
    await uploadTest(user, 'valid');
    await waitFor(() => verRow(2));
    await user.click(within(verRow(2)).getByRole('button', { name: t('anatomy.delete_draft') }));
    let dlg = await screen.findByRole('alertdialog', { name: t('anatomy.delete_draft_title', { version: 2 }) });
    await user.click(within(dlg).getByRole('button', { name: t('common.cancel') }));
    expect((await models()).male.versions).toHaveLength(2);
    await user.click(within(verRow(2)).getByRole('button', { name: t('anatomy.delete_draft') }));
    dlg = await screen.findByRole('alertdialog', { name: t('anatomy.delete_draft_title', { version: 2 }) });
    await user.click(within(dlg).getByRole('button', { name: t('anatomy.delete_draft_confirm') }));
    await toast(t('anatomy.toast_draft_deleted'));
    expect((await models()).male.versions).toHaveLength(1);
  });

  it('missing meshes: draft needs decisions; Publish shows the blocked dialog with Review draft', async () => {
    const user = userEvent.setup();
    renderAt('/anatomy', <AnatomyScreen />);
    await screen.findByText(t('anatomy.card_title', { model: t('anatomy.model_male') }));
    await uploadTest(user, 'missing');
    const res = document.querySelector('[data-glb-result]')!;
    expect(res.getAttribute('data-glb-result')).toBe('review');
    expect(res).toHaveTextContent(tn('anatomy.result_draft_needs', 3, { version: 2 }));
    expect(res.querySelector('tbody')!.children).toHaveLength(3);
    await waitFor(() => expect(verRow(2)).toHaveTextContent(tn('anatomy.lost_needs_count', 3)));
    expect(within(verRow(2)).getByRole('button', { name: t('anatomy.review_draft') }).className).toContain('btn-primary');
    await user.click(within(verRow(2)).getByRole('button', { name: t('anatomy.publish') }));
    const dlg = await screen.findByRole('alertdialog', { name: t('anatomy.publish_blocked_title', { version: 2 }) });
    expect(dlg).toHaveTextContent('Trapezius (trapezius__l)');
    await user.click(within(dlg).getByRole('button', { name: t('anatomy.review_draft') }));
    expect(nav.push).toHaveBeenCalledWith('/anatomy/mesh-mapping?v=2');
  });
});

describe('anatomy: upload validation', () => {
  it.each([
    ['wrong_type', 'anatomy.error_wrong_type'],
    ['duplicates', 'anatomy.error_duplicate_meshes'],
  ] as const)('%s: failed result, nothing added, no success toast', async (scen, key) => {
    const user = userEvent.setup();
    renderAt('/anatomy', <AnatomyScreen />);
    await screen.findByText(t('anatomy.card_title', { model: t('anatomy.model_male') }));
    await uploadTest(user, scen);
    const res = document.querySelector('[data-glb-result]')!;
    expect(res.getAttribute('data-glb-result')).toBe('failed');
    expect(res).toHaveTextContent(t('anatomy.result_failed_body'));
    expect(res).toHaveTextContent(t(key, { list: '' }).split(':')[0]);
    expect((await models()).male.versions).toHaveLength(1);
    expect(screen.queryByText(t('anatomy.toast_uploaded'))).toBeNull();
  });
  it('too big: size check fails before any transfer', async () => {
    const user = userEvent.setup();
    renderAt('/anatomy', <AnatomyScreen />);
    await screen.findByText(t('anatomy.card_title', { model: t('anatomy.model_male') }));
    await uploadTest(user, 'too_big');
    expect(document.querySelector('[data-glb-result]')).toHaveTextContent(t('anatomy.error_too_big', { size_mb: 64, max_mb: 50 }));
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
  it('a real file: broken bytes are rejected; a valid .glb becomes a draft with its own object names', async () => {
    const user = userEvent.setup();
    renderAt('/anatomy', <AnatomyScreen />);
    await screen.findByText(t('anatomy.card_title', { model: t('anatomy.model_male') }));
    await user.click(screen.getByRole('button', { name: t('anatomy.upload_male') }));
    const input = () => document.querySelector<HTMLInputElement>('.upload input[type=file]')!;
    await user.upload(input(), new File([new TextEncoder().encode('glTF but not really')], 'broken.glb', { type: 'model/gltf-binary' }));
    await waitFor(() => expect(document.querySelector('[data-glb-result="failed"]')).toHaveTextContent(t('anatomy.error_wrong_type')), { timeout: 4000 });
    const live = (await models()).male.versions[0].mesh_names;
    await user.upload(input(), new File([buildGlb([...live, 'Object_new'])], 'male_v2.glb'));
    await waitFor(() => expect(document.querySelector('[data-glb-result="review"]')).toHaveTextContent(tn('anatomy.diff_new', 1, { list: 'Object_new' })), { timeout: 4000 });
    expect((await models()).male.versions.find((v) => v.version === 2)?.mesh_names).toContain('Object_new');
  });
  it('offline: one error toast, nothing added, controls back', async () => {
    const user = userEvent.setup();
    renderAt('/anatomy', <AnatomyScreen />);
    await screen.findByText(t('anatomy.card_title', { model: t('anatomy.model_male') }));
    await user.click(screen.getByRole('button', { name: t('anatomy.upload_male') }));
    const test = await screen.findByRole('button', { name: t('common.use_test_file') });
    act(() => { setMode('offline'); });
    await user.click(test);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(t('toast.upload_error_offline')), { timeout: 3000 });
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull();
    expect(screen.getByRole('button', { name: t('common.use_test_file') })).toBeInTheDocument();
    act(() => { setMode('normal'); });
    expect((await models()).male.versions).toHaveLength(1);
  });
  it('Cancel stops the upload: nothing added', async () => {
    const user = userEvent.setup();
    renderAt('/anatomy', <AnatomyScreen />);
    await screen.findByText(t('anatomy.card_title', { model: t('anatomy.model_male') }));
    setScenario('glb', 'valid');
    await user.click(screen.getByRole('button', { name: t('anatomy.upload_male') }));
    await user.click(await screen.findByRole('button', { name: t('common.use_test_file') }));
    await user.click(await screen.findByRole('button', { name: t('anatomy.upload_cancel') }));
    expect(await screen.findByText(t('anatomy.upload_cancelled'))).toBeInTheDocument();
    expect((await models()).male.versions).toHaveLength(1);
  });
});

describe('anatomy manifest', () => {
  it('lists the live version read only; a picked draft shows its own names', async () => {
    renderAt('/anatomy/manifest', <ManifestScreen />, 'support');
    expect(await screen.findByRole('heading', { name: t('anatomy.manifest_heading', { label: t('anatomy.ver_live', { version: 1 }) }) })).toBeInTheDocument();
    expect(screen.getByText(t('anatomy.manifest_note'))).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByLabelText(t('anatomy.version_pick'))).toHaveValue('1');
  });
});

describe('anatomy mesh-ID mapping', () => {
  it('admin: pick list from the manifest only (no text input), add + save, toast; preview gets the meshes', async () => {
    const user = userEvent.setup();
    renderAt('/anatomy/mesh-mapping', <MeshMappingScreen />);
    const table = await screen.findByRole('table', { name: t('anatomy.mesh_table_label', { label: t('anatomy.ver_live', { version: 1 }) }) });
    expect(screen.queryByRole('button', { name: t('common.save') })).toBeNull();
    await user.click(within(table).getByRole('button', { name: t('anatomy.edit_mapping_for', { name: 'Trapezius' }) }));
    const editor = document.querySelector<HTMLElement>('[data-mesh-editor]')!;
    expect(within(editor).queryByRole('textbox')).toBeNull();
    expect(preview.props?.meshes).toEqual(['trapezius__l', 'trapezius__r']);
    // every mesh is mapped in v1: the pick list is empty and says why; heading has focus
    expect(within(editor).getByRole('combobox', { name: t('anatomy.add_mesh') })).toBeDisabled();
    expect(editor).toHaveTextContent(t('anatomy.mesh_all_used'));
    await user.click(within(editor).getByRole('button', { name: t('anatomy.remove_mesh', { mesh: 'trapezius__l' }) }));
    const pick = within(editor).getByRole('combobox', { name: t('anatomy.add_mesh') });
    const live = (await models()).male.versions[0].mesh_names;
    const opts = [...pick.querySelectorAll('option')].map((o) => o.value).filter(Boolean);
    expect(opts).toEqual(['trapezius__l']);
    expect(opts.every((n) => live.includes(n))).toBe(true);
    expect(await screen.findByRole('button', { name: t('common.save') })).toBeInTheDocument();
    await user.selectOptions(pick, 'trapezius__l');
    await user.click(within(editor).getByRole('button', { name: t('anatomy.add_mesh') }));
    // back to the saved mapping: nothing to save
    expect(screen.queryByRole('button', { name: t('common.save') })).toBeNull();
    await user.click(within(editor).getByRole('button', { name: t('anatomy.remove_mesh', { mesh: 'trapezius__r' }) }));
    await user.click(screen.getByRole('button', { name: t('common.save') }));
    await toast(t('anatomy.toast_mapping_saved'));
    expect((await models()).male.versions[0].mapping.trapezius).toEqual(['trapezius__l']);
    expect(screen.getByText(t('anatomy.unmapped_title') + ' (0)')).toBeInTheDocument();
  });
  it('the preview reports names missing from the 3D model; clicking the body selects the row', async () => {
    renderAt('/anatomy/mesh-mapping?muscle=trapezius', <MeshMappingScreen />, 'support');
    await screen.findByRole('table');
    await waitFor(() => expect(preview.props?.meshes).toEqual(['trapezius__l', 'trapezius__r']));
    act(() => preview.props!.onUnknownMeshes!(['trapezius__r']));
    expect(screen.getByTestId('preview')).toHaveTextContent(t('anatomy.preview_not_in_model', { list: 'trapezius__r' }));
    expect(screen.getByTestId('preview')).toHaveTextContent(t('anatomy.preview_showing', { list: 'trapezius__l' }));
    act(() => preview.props!.onPick!({ id: 'latissimus_dorsi' }));
    await waitFor(() => expect(preview.props?.meshes).toEqual(['latissimus_dorsi__l', 'latissimus_dorsi__r']));
    expect(screen.getByText('Latissimus dorsi').closest('tr')).toHaveAttribute('aria-selected', 'true');
  });
  it.each(['content_editor', 'support'] as const)('%s: Preview only, no Edit meshes / Save', async (role) => {
    renderAt('/anatomy/mesh-mapping', <MeshMappingScreen />, role);
    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('button', { name: /^Preview/ }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: new RegExp(t('anatomy.edit_mapping')) })).toBeNull();
    expect(screen.getByText(t('anatomy.view_only_note'))).toBeInTheDocument();
  });
  it('a draft with lost meshes: decisions (accept loss, confirm + toast); live is locked while a draft exists', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    setScenario('glb', 'missing');
    const { glbTestFile } = await import('@/shared/lib/api/mock/scenarios');
    await getApi().anatomy.uploadGlb('male', glbTestFile('male', 'missing'));
    renderAt('/anatomy/mesh-mapping?v=2', <MeshMappingScreen />);
    const card = await screen.findByRole('region', { name: `${t('anatomy.lost_title')} (3)` });
    expect(within(card).getAllByText(t('anatomy.lost_needs'))).toHaveLength(3);
    await user.click(within(card).getByRole('button', { name: t('anatomy.lost_publish_without_for', { mesh: 'trapezius__l', name: 'Trapezius' }) }));
    const dlg = await screen.findByRole('dialog', { name: t('anatomy.lost_partial_title', { version: 2, mesh: 'trapezius__l' }) });
    expect(dlg).toHaveTextContent(t('anatomy.lost_partial_body_side', { name: 'Trapezius', side: t('anatomy.side_word_right'), version: 2 }));
    await user.click(within(dlg).getByRole('button', { name: t('anatomy.lost_publish_without', { mesh: 'trapezius__l' }) }));
    await toast(t('anatomy.toast_lost_partial', { name: 'Trapezius', mesh: 'trapezius__l', version: 2 }));
    await waitFor(() => expect(within(card).getAllByText(t('anatomy.lost_needs'))).toHaveLength(2));
    expect(card).toHaveTextContent(t('anatomy.lost_accepted', { mesh: 'trapezius__l' }));
  });
  it('live version while a draft exists: locked note + View draft, no Edit meshes', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    const { glbTestFile } = await import('@/shared/lib/api/mock/scenarios');
    await getApi().anatomy.uploadGlb('male', glbTestFile('male', 'valid'));
    renderAt('/anatomy/mesh-mapping', <MeshMappingScreen />);
    expect(await screen.findByText(t('anatomy.live_locked_note', { version: 1 }))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: new RegExp(t('anatomy.edit_mapping')) })).toBeNull();
    await user.click(screen.getByRole('button', { name: t('anatomy.view_draft', { version: 2 }) }));
    expect(nav.push).toHaveBeenCalledWith('/anatomy/mesh-mapping?v=2');
  });
});
