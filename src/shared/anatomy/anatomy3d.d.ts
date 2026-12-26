/* Types for the generated ES-module port of fitzone-design/src/anatomy3d.js (the renderer contract in its header).
   Only what the admin uses is typed; extend here when a screen needs more. */
export type BodyView = 'front' | 'back' | 'left' | 'right';
export type MeshSide = 'l' | 'r';

export interface MeshInfo { mesh_name: string; id: string; side: MeshSide; layer: 'superficial' | 'deep'; group: string }
export interface HighlightMeshResult { found: string[]; unknown: string[] }
/** fitzone:view-settled: the camera came to rest (drag, setView, focus); view is the nearest of the four. */
export interface ViewSettledDetail { view: BodyView; exact: boolean }

export interface MuscleSelectedDetail {
  id: string; side: MeshSide; mesh: string; nearby: string[]; pick: 'hit' | 'nearest'; distance: number;
}

export interface ViewerOptions {
  view?: BodyView;
  autoHighlight?: boolean;
  names?: Record<string, string>;
  labelPosition?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  labels?: Record<string, string>;
  pickTolerancePx?: number;
}

export interface AnatomyViewer {
  setView(view: BodyView): void;
  highlight(ids: string[], o?: { related?: string[] }): void;
  clearHighlight(): void;
  highlightMesh(names: string | string[], o?: { reveal?: boolean }): HighlightMeshResult;
  listMeshes(): MeshInfo[];
  resetCamera(): void;
  setFrameInsets(o: { top?: number; bottom?: number }): void;
  /** Frames a muscle with its body region. straight: end on the nearest of the four views; both: both sides in frame;
      fill: share of the free height (between the insets) the region fills. null when the muscle isn't visible. */
  focusMuscle(id: string, side: string | null | undefined, o?: {
    insetTop?: number; insetBottom?: number; framing?: 'region' | 'muscle'; straight?: boolean; both?: boolean; fill?: number;
  }): { framing: 'region' | 'muscle'; regionFraction: number } | null;
  setNames(names: Record<string, string>): void;
  dispose(): void;
}

declare const api: {
  createAnatomyViewer(container: HTMLElement, opts?: ViewerOptions): AnatomyViewer;
  MUSCLE_IDS: string[];
  THREE_VERSION: string;
  ok: boolean;
};
export default api;
export const THREE_VERSION: string;
export const MUSCLE_IDS: string[];
export function createAnatomyViewer(container: HTMLElement, opts?: ViewerOptions): AnatomyViewer;
