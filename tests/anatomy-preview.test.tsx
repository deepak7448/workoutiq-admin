/* AnatomyPreview lifecycle against a stub of the anatomy3d module (jsdom has no WebGL): one viewer per mount,
   covers follow the module's events, highlight / mesh props reach the viewer, and unmount disposes it. */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AnatomyPreviewInner from '@/shared/anatomy/AnatomyPreviewInner';
import { t, ts } from '@/shared/copy';

const viewer = {
  setView: vi.fn(), highlight: vi.fn(), clearHighlight: vi.fn(), resetCamera: vi.fn(),
  highlightMesh: vi.fn((names: string[]) => ({ found: names.filter((n) => n !== 'bogus__l'), unknown: names.filter((n) => n === 'bogus__l') })),
  listMeshes: vi.fn(() => [{ mesh_name: 'deltoid_lateral__l', id: 'deltoid_lateral', side: 'l', layer: 'superficial', group: 'shoulders' }]),
  setFrameInsets: vi.fn(), setNames: vi.fn(), dispose: vi.fn(), focusMuscle: vi.fn(() => null),
};
const create = vi.fn((_el: HTMLElement, _o: unknown) => viewer);
vi.mock('@/shared/anatomy/anatomy3d.js', () => ({ default: { createAnatomyViewer: (el: HTMLElement, o: unknown) => create(el, o) } }));

describe('AnatomyPreview', () => {
  it('loading cover -> ready; props drive the viewer; unmount disposes', async () => {
    const onMeshes = vi.fn();
    const onUnknown = vi.fn();
    const { container, rerender, unmount } = render(<AnatomyPreviewInner highlight={{ ids: ['deltoid_lateral'] }} onMeshes={onMeshes} />);
    expect(create).toHaveBeenCalledOnce();
    expect(create.mock.calls[0][1]).toMatchObject({ autoHighlight: false });
    // one 3D body (2026-12-15): the module takes no model option
    expect(create.mock.calls[0][1]).not.toHaveProperty('model');
    expect(screen.getByRole('status')).toHaveTextContent(ts('model_3d_loading'));
    const stage = container.querySelector('.pv-stage')!;
    await act(async () => { stage.dispatchEvent(new CustomEvent('fitzone:ready', { bubbles: true })); });
    expect(screen.queryByRole('status')).toBeNull();
    expect(viewer.highlight).toHaveBeenCalledWith(['deltoid_lateral'], { related: [] });
    expect(onMeshes).toHaveBeenCalledWith(viewer.listMeshes.mock.results[0].value);
    rerender(<AnatomyPreviewInner meshes={['deltoid_lateral__l', 'bogus__l']} onUnknownMeshes={onUnknown} />);
    expect(onUnknown).toHaveBeenLastCalledWith(['bogus__l']);
    fireEvent.click(screen.getByRole('button', { name: /back/i }));
    expect(viewer.setView).toHaveBeenLastCalledWith('back');
    unmount();
    expect(viewer.dispose).toHaveBeenCalledOnce();
  });
  it('the switch follows the side the body settled on (after a drag)', async () => {
    const { container } = render(<AnatomyPreviewInner />);
    const stage = container.querySelector('.pv-stage')!;
    await act(async () => { stage.dispatchEvent(new CustomEvent('fitzone:ready')); });
    await act(async () => { stage.dispatchEvent(new CustomEvent('fitzone:view-settled', { detail: { view: 'back', exact: true } })); });
    expect(screen.getByRole('button', { name: /back/i })).toHaveAttribute('aria-pressed', 'true');
  });
  it('focus: after ready, frames the muscle straight on, both sides, clear of the switch row; never refocuses', async () => {
    viewer.focusMuscle.mockClear();
    viewer.setFrameInsets.mockClear();
    const { container } = render(<AnatomyPreviewInner highlight={{ ids: ['adductors'] }} focus="adductors" />);
    const stage = container.querySelector('.pv-stage') as HTMLElement;
    const bar = container.querySelector('.pv-bar') as HTMLElement;
    // jsdom has no layout: a 400px stage with a 40px switch row at its bottom
    stage.getBoundingClientRect = () => ({ top: 0, bottom: 400, height: 400 }) as DOMRect;
    bar.getBoundingClientRect = () => ({ top: 348, bottom: 388, height: 40 }) as DOMRect;
    expect(viewer.focusMuscle).not.toHaveBeenCalled();
    await act(async () => { stage.dispatchEvent(new CustomEvent('fitzone:ready')); });
    // only the switch row is kept clear (no room for a caption row)
    expect(viewer.setFrameInsets).toHaveBeenCalledWith({ top: 0, bottom: 60 });
    expect(viewer.focusMuscle).toHaveBeenCalledWith('adductors', null, { framing: 'region', straight: true, both: true, fill: 0.6, insetTop: 0, insetBottom: 60 });
    fireEvent.click(screen.getByRole('button', { name: /back/i }));
    expect(viewer.setView).toHaveBeenLastCalledWith('back');
    expect(viewer.focusMuscle).toHaveBeenCalledOnce();
  });
  it('no focus (Muscle mapping, 3D body): room for a caption row, never focusMuscle', async () => {
    viewer.focusMuscle.mockClear();
    viewer.setFrameInsets.mockClear();
    const { container } = render(<AnatomyPreviewInner highlight={{ ids: ['adductors'] }} />);
    const stage = container.querySelector('.pv-stage') as HTMLElement;
    const bar = container.querySelector('.pv-bar') as HTMLElement;
    stage.getBoundingClientRect = () => ({ top: 0, bottom: 400, height: 400 }) as DOMRect;
    bar.getBoundingClientRect = () => ({ top: 348, bottom: 388, height: 40 }) as DOMRect;
    await act(async () => { stage.dispatchEvent(new CustomEvent('fitzone:ready')); });
    expect(viewer.setFrameInsets).toHaveBeenCalledWith({ top: 0, bottom: 108 });
    expect(viewer.focusMuscle).not.toHaveBeenCalled();
  });
  it('view switch uses the capitalised view names (Front, Back, Left, Right), as the prototype', () => {
    render(<AnatomyPreviewInner />);
    const group = screen.getByRole('group', { name: t('common.view_label_preview') });
    expect([...group.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Front', 'Back', 'Left', 'Right']);
  });
  it('engine error shows the error cover; Reload creates a new viewer', async () => {
    create.mockClear();
    const { container } = render(<AnatomyPreviewInner />);
    await act(async () => { container.querySelector('.pv-stage')!.dispatchEvent(new CustomEvent('fitzone:error', { detail: { message: 'x' } })); });
    expect(screen.getByText(ts('model_3d_error_title'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: ts('reload') }));
    expect(create).toHaveBeenCalledTimes(2);
  });
});

describe('AnatomyPreview full screen (Muscle mapping)', () => {
  const setEnabled = (on: boolean) => Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: on });
  const setElement = (el: Element | null) => Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: el });
  afterEach(() => { setEnabled(false); setElement(null); });

  it('only with the prop and where the browser allows full screen', () => {
    setEnabled(true);
    const { rerender } = render(<AnatomyPreviewInner />);
    expect(screen.queryByRole('button', { name: t('common.fullscreen_enter') })).toBeNull();
    setEnabled(false);
    rerender(<AnatomyPreviewInner fullscreen />);
    expect(screen.queryByRole('button', { name: t('common.fullscreen_enter') })).toBeNull();
  });
  it('the button puts the panel in full screen; leaving (Escape or the button) follows the document', async () => {
    setEnabled(true);
    const request = vi.fn(() => Promise.resolve());
    const exit = vi.fn(() => Promise.resolve());
    HTMLElement.prototype.requestFullscreen = request;
    document.exitFullscreen = exit;
    const { container } = render(<AnatomyPreviewInner fullscreen />);
    const panel = container.querySelector('.pv') as HTMLElement;
    fireEvent.click(screen.getByRole('button', { name: t('common.fullscreen_enter') }));
    expect(request).toHaveBeenCalledOnce();
    expect(request.mock.contexts[0]).toBe(panel);
    await act(async () => { setElement(panel); document.dispatchEvent(new Event('fullscreenchange')); });
    fireEvent.click(screen.getByRole('button', { name: t('common.fullscreen_exit') }));
    expect(exit).toHaveBeenCalledOnce();
    // Escape is the browser's: it only fires fullscreenchange
    await act(async () => { setElement(null); document.dispatchEvent(new Event('fullscreenchange')); });
    expect(screen.getByRole('button', { name: t('common.fullscreen_enter') })).toBeInTheDocument();
  });
});
