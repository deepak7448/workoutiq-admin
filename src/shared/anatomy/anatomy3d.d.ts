/* Types for the generated ES-module port of fitzone-design/src/anatomy3d.js (the renderer contract in its header).
   Only what the admin uses is typed; extend here when a screen needs more. */
export type BodyModel = 'male' | 'female';
export type BodyView = 'front' | 'back' | 'left' | 'right';
export type MeshSide = 'l' | 'r';

export interface MeshInfo { mesh_name: string; id: string; side: MeshSide; layer: 'superficial' | 'deep'; group: string }
export interface HighlightMeshResult { found: string[]; unknown: string[] }
export interface MuscleSelectedDetail {
  id: string; side: MeshSide; mesh: string; nearby: string[]; pick: 'hit' | 'nearest'; distance: number;
}

export interface ViewerOptions {
  model?: BodyModel;
  view?: BodyView;
  autoHighlight?: boolean;
  names?: Record<string, string>;
  labelPosition?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  labels?: Record<string, string>;
  pickTolerancePx?: number;
}

export interface AnatomyViewer {
  setModel(model: BodyModel): void;
  setView(view: BodyView): void;
  highlight(ids: string[], o?: { related?: string[] }): void;
  clearHighlight(): void;
  highlightMesh(names: string | string[], o?: { reveal?: boolean }): HighlightMeshResult;
  listMeshes(): MeshInfo[];
  resetCamera(): void;
  setFrameInsets(o: { top?: number; bottom?: number }): void;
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
