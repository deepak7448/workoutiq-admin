/* Anatomy (D-22): the 3D body ships with the apps, so both screens are read only for every role. The mesh names
   come from the bundled manifest (never typed); the muscle list from the API.
   The 3D preview is stubbed (jsdom has no WebGL); its real lifecycle is in anatomy-preview.test.tsx. */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '@/shared/copy';
import { AnatomyScreen } from '@/features/anatomy/components/AnatomyScreen';
import { ManifestScreen } from '@/features/anatomy/components/ManifestScreen';
import { bodyHref, muscleParam } from '@/features/anatomy/lib/params';
import { BODY_MODEL, meshesOf } from '@/shared/anatomy/body';
import { Providers } from '@/shared/layout/Providers';
import type { StaffRole } from '@/shared/types/data';
import { devSignInAs } from './fake-api/server';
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

describe('anatomy: the bundled body and untrusted URL params', () => {
  it('meshes come from the manifest, by muscle', () => {
    expect(meshesOf('trapezius')).toEqual(['trapezius__l', 'trapezius__r']);
    expect(meshesOf('not_a_muscle')).toEqual([]);
    expect(BODY_MODEL.structures.length).toBeGreaterThan(0);
  });
  it('?muscle= is checked; links encode it', () => {
    expect(muscleParam(new URLSearchParams('muscle=trapezius'))).toBe('trapezius');
    expect(muscleParam(new URLSearchParams('muscle=<script>'))).toBeNull();
    expect(bodyHref('trapezius')).toBe('/anatomy?muscle=trapezius');
    expect(bodyHref()).toBe('/anatomy');
  });
});

describe('anatomy body: muscle -> meshes, view only', () => {
  it('clicking the body selects the row and previews its meshes', async () => {
    renderAt('/anatomy?muscle=trapezius', <AnatomyScreen />, 'support');
    await screen.findByRole('table');
    await waitFor(() => expect(preview.props?.meshes).toEqual(['trapezius__l', 'trapezius__r']));
    act(() => preview.props!.onPick!({ id: 'latissimus_dorsi' }));
    await waitFor(() => expect(preview.props?.meshes).toEqual(['latissimus_dorsi__l', 'latissimus_dorsi__r']));
    expect(screen.getByText('Latissimus dorsi').closest('tr')).toHaveAttribute('aria-selected', 'true');
  });
  it.each(['admin', 'content_editor', 'support'] as const)('%s: Preview only; nothing to upload, edit or save', async (role) => {
    renderAt('/anatomy', <AnatomyScreen />, role);
    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('button', { name: /^Preview/ }).length).toBeGreaterThan(0);
    expect(screen.getByText(t('anatomy.view_only_note'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /upload|publish|save|edit/i })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
  });
});

describe('anatomy manifest', () => {
  it('lists every mesh of the bundled body, read only', async () => {
    renderAt('/anatomy/manifest', <ManifestScreen />, 'support');
    expect(await screen.findByText(t('anatomy.manifest_note'))).toBeInTheDocument();
    expect(screen.getByText(t('anatomy.manifest_count', { n: BODY_MODEL.structures.length }), { exact: false })).toBeInTheDocument();
    expect(screen.getByText('trapezius__l')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});
