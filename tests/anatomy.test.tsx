/* Anatomy: versions, manifest and mesh-ID mapping. Since D-22 (step 3 data) anatomy is view only for every role:
   nothing is offered to upload, publish, roll back or edit, and the API refuses it. The upload / version / mapping
   panels stay in the code until D-22 step 8 removes them.
   The 3D preview is stubbed (jsdom has no WebGL); its real lifecycle is in anatomy-preview.test.tsx. */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '@/shared/copy';
import { AnatomyScreen } from '@/features/anatomy/components/AnatomyScreen';
import { ManifestScreen } from '@/features/anatomy/components/ManifestScreen';
import { MeshMappingScreen } from '@/features/anatomy/components/MeshMappingScreen';
import { anatomyHref, parseAnatomyParams } from '@/features/anatomy/lib/params';
import { sameMap, withMesh, withoutMesh } from '@/features/anatomy/lib/meshForm';
import { Providers } from '@/shared/layout/Providers';
import { getApi } from '@/shared/lib/api';
import { devSignInAs } from '@/shared/lib/api/mock/server';
import type { StaffRole } from '@/shared/types/data';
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

beforeEach(() => { preview.props = null; nav.search = new URLSearchParams(); });

describe('anatomy: URL params are untrusted', () => {
  it('parses version / muscle and falls back safely', () => {
    expect(parseAnatomyParams(new URLSearchParams('v=3&muscle=trapezius'))).toEqual({ version: 3, muscle: 'trapezius', upload: false });
    expect(parseAnatomyParams(new URLSearchParams('model=female&v=-1&muscle=<script>'))).toEqual({ version: null, muscle: null, upload: false });
    expect(parseAnatomyParams(new URLSearchParams('v=1e3'))).toMatchObject({ version: null });
    expect(anatomyHref('mesh', { version: 2, muscle: 'trapezius' })).toBe('/anatomy/mesh-mapping?v=2&muscle=trapezius');
    expect(anatomyHref('versions', { version: 2 })).toBe('/anatomy');
  });
  it('mesh form helpers keep manifest order', () => {
    const order = new Map(['a__l', 'a__r', 'b__l'].map((n, i) => [n, i]));
    const m = withMesh({ a: ['a__r'] }, 'a', 'a__l', order);
    expect(m.a).toEqual(['a__l', 'a__r']);
    expect(sameMap(withMesh(withoutMesh(m, 'a', 'a__l'), 'a', 'a__l', order), m)).toBe(true);
  });
});


describe('anatomy versions: view only for every role (D-22)', () => {
  it.each(['admin', 'content_editor', 'support'] as const)('%s: view-only note; no upload / publish / roll back / delete', async (role) => {
    renderAt('/anatomy?upload=1', <AnatomyScreen />, role);
    expect(await screen.findByText(t('anatomy.view_only_note'))).toBeInTheDocument();
    expect(screen.getByText(t('anatomy.card_title'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /upload/i })).toBeNull();
    expect(screen.queryByRole('button', { name: t('anatomy.publish') })).toBeNull();
    expect(screen.queryByRole('button', { name: t('anatomy.delete_draft') })).toBeNull();
    expect(screen.queryByText(t('anatomy.rollback_none'))).toBeNull();
    // ?upload=1 can't open the panel either
    expect(document.querySelector('[data-glb-result]')).toBeNull();
    expect(screen.queryByRole('heading', { name: t('anatomy.upload_title') })).toBeNull();
    // one 3D body (2026-12-15): no body model choice
    expect(screen.queryByRole('radio')).toBeNull();
  });
  it('the API refuses every anatomy write, even for an admin', async () => {
    devSignInAs('admin');
    const api = getApi().anatomy;
    const live = (await api.model()).versions[0];
    const refused = [
      api.uploadGlb({ facts: { name: 'male.glb', type: 'model/gltf-binary', size_mb: 1 } }),
      api.saveMeshMapping(live.version, live.mapping),
      api.acceptLoss(live.version, 'trapezius'),
      api.publish(live.version),
      api.rollback(),
      api.deleteDraft(live.version),
    ];
    for (const call of refused) await expect(call).rejects.toMatchObject({ kind: 'forbidden' });
    expect((await api.model()).versions).toHaveLength(1);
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
  it.each(['admin', 'content_editor', 'support'] as const)('%s: Preview only, no Edit meshes / Save', async (role) => {
    renderAt('/anatomy/mesh-mapping', <MeshMappingScreen />, role);
    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('button', { name: /^Preview/ }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: new RegExp(t('anatomy.edit_mapping')) })).toBeNull();
    expect(screen.queryByRole('button', { name: t('common.save') })).toBeNull();
    expect(screen.getByText(t('anatomy.view_only_note'))).toBeInTheDocument();
  });
});
