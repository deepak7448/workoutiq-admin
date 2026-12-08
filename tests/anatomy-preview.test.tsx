/* AnatomyPreview lifecycle against a stub of the anatomy3d module (jsdom has no WebGL): one viewer per mount,
   covers follow the module's events, highlight / mesh props reach the viewer, and unmount disposes it. */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AnatomyPreviewInner from '@/shared/anatomy/AnatomyPreviewInner';
import { t, ts } from '@/shared/copy';

const viewer = {
  setModel: vi.fn(), setView: vi.fn(), highlight: vi.fn(), clearHighlight: vi.fn(), resetCamera: vi.fn(),
  highlightMesh: vi.fn((names: string[]) => ({ found: names.filter((n) => n !== 'bogus__l'), unknown: names.filter((n) => n === 'bogus__l') })),
  listMeshes: vi.fn(() => [{ mesh_name: 'deltoid_lateral__l', id: 'deltoid_lateral', side: 'l', layer: 'superficial', group: 'shoulders' }]),
  setFrameInsets: vi.fn(), setNames: vi.fn(), dispose: vi.fn(),
};
const create = vi.fn((_el: HTMLElement, _o: unknown) => viewer);
vi.mock('@/shared/anatomy/anatomy3d.js', () => ({ default: { createAnatomyViewer: (el: HTMLElement, o: unknown) => create(el, o) } }));

describe('AnatomyPreview', () => {
  it('loading cover -> ready; props drive the viewer; unmount disposes', async () => {
    const onMeshes = vi.fn();
    const onUnknown = vi.fn();
    const { container, rerender, unmount } = render(<AnatomyPreviewInner model="male" highlight={{ ids: ['deltoid_lateral'] }} onMeshes={onMeshes} />);
    expect(create).toHaveBeenCalledOnce();
    expect(create.mock.calls[0][1]).toMatchObject({ model: 'male', autoHighlight: false });
    expect(screen.getByRole('status')).toHaveTextContent(ts('model_3d_loading'));
    const stage = container.querySelector('.pv-stage')!;
    await act(async () => { stage.dispatchEvent(new CustomEvent('fitzone:ready', { bubbles: true })); });
    expect(screen.queryByRole('status')).toBeNull();
    expect(viewer.highlight).toHaveBeenCalledWith(['deltoid_lateral'], { related: [] });
    expect(onMeshes).toHaveBeenCalledWith(viewer.listMeshes.mock.results[0].value);
    rerender(<AnatomyPreviewInner model="female" meshes={['deltoid_lateral__l', 'bogus__l']} onUnknownMeshes={onUnknown} />);
    expect(viewer.setModel).toHaveBeenLastCalledWith('female');
    expect(onUnknown).toHaveBeenLastCalledWith(['bogus__l']);
    fireEvent.click(screen.getByRole('button', { name: /back/i }));
    expect(viewer.setView).toHaveBeenLastCalledWith('back');
    unmount();
    expect(viewer.dispose).toHaveBeenCalledOnce();
  });
  it('view switch uses the capitalised view names (Front, Back, Left, Right), as the prototype', () => {
    render(<AnatomyPreviewInner model="male" />);
    const group = screen.getByRole('group', { name: t('common.view_label_preview') });
    expect([...group.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Front', 'Back', 'Left', 'Right']);
  });
  it('engine error shows the error cover; Reload creates a new viewer', async () => {
    create.mockClear();
    const { container } = render(<AnatomyPreviewInner model="male" />);
    await act(async () => { container.querySelector('.pv-stage')!.dispatchEvent(new CustomEvent('fitzone:error', { detail: { message: 'x' } })); });
    expect(screen.getByText(ts('model_3d_error_title'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: ts('reload') }));
    expect(create).toHaveBeenCalledTimes(2);
  });
});
