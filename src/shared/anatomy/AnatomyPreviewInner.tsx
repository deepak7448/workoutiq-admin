'use client';
/* The 3D preview panel (prototype p7 "pv"): one anatomy3d viewer in a stage, a view switcher, a caption line, and
   loading / error covers. three.js is only in this chunk: AnatomyPreview loads it with next/dynamic (ssr: false).
   The viewer is created once per mount and disposed on unmount (renderer, geometries, materials, listeners). */
import { useEffect, useRef, useState } from 'react';
import { t, ts } from '@/shared/copy';
import { EXPLORE_STRINGS, VIEWER_LABELS } from '@/shared/data/copy';
import { MUSCLES } from '@/shared/data/content';
import { Icon } from '@/shared/ui/Icon';
import anatomy, { type AnatomyViewer, type BodyModel, type BodyView, type MeshInfo, type MuscleSelectedDetail } from './anatomy3d.js';

/** Button label for a view: the capitalised copy_explore strings (Front, Back…), as the prototype's switch uses;
    viewer_labels.view_* are lower-case canvas fragments ("turned, closest to the front"). */
export function viewLabel(v: BodyView): string {
  return EXPLORE_STRINGS[`view_${v}`] ?? v;
}

export interface AnatomyPreviewProps {
  model: BodyModel;
  /** Muscle ids to select (both sides) and related ids (secondary highlight). */
  highlight?: { ids: string[]; related?: string[] };
  /** Exact mesh names to select (admin mesh mapping); wins over `highlight`. */
  meshes?: string[];
  /** Line under the stage (aria-live), e.g. "Showing: Lateral deltoid". */
  caption?: string;
  /** id -> display name (defaults to muscles.json). */
  names?: Record<string, string>;
  onPick?: (d: MuscleSelectedDetail) => void;
  /** The meshes in the loaded model (for manifest checks), once ready. */
  onMeshes?: (m: MeshInfo[]) => void;
  /** Result of applying `meshes`: names the model doesn't have. */
  onUnknownMeshes?: (names: string[]) => void;
  /** Views the current selection can be seen from (muscles.json `views`). When the body faces another way, it turns
      to the first one. Pass a memoised array: a new array re-applies. */
  showFrom?: BodyView[];
}

const VIEWS: BodyView[] = ['front', 'back', 'left', 'right'];

/** Lose a canvas's WebGL context at once (getContext returns the existing one; a different type returns null). */
function releaseContext(canvas: HTMLCanvasElement | null) {
  if (!canvas) return;
  const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
}
const DEFAULT_NAMES = Object.fromEntries(MUSCLES.map((m) => [m.id, m.display_name]));

export default function AnatomyPreviewInner({ model, highlight, meshes, caption, names, onPick, onMeshes, onUnknownMeshes, showFrom }: AnatomyPreviewProps) {
  const stage = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const viewer = useRef<AnatomyViewer | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [view, setView] = useState<BodyView>('front');
  const [attempt, setAttempt] = useState(0);
  const cb = useRef({ onPick, onMeshes, onUnknownMeshes });
  useEffect(() => { cb.current = { onPick, onMeshes, onUnknownMeshes }; });
  const initial = useRef({ model, view, names });

  // create / dispose
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const onReady = () => {
      setStatus('ready');
      const v = viewer.current;
      if (!v) return;
      // frame the body clear of the view switcher + caption bar (two rows), measured once the stage has a size
      const st = el.getBoundingClientRect();
      const b = bar.current?.getBoundingClientRect();
      if (b && st.height > 50) v.setFrameInsets({ top: 0, bottom: Math.ceil(st.bottom - b.top + b.height + 16) });
      v.setView(initial.current.view);
      cb.current.onMeshes?.(v.listMeshes());
    };
    const onError = () => setStatus('error');
    const onSel = (e: Event) => { const d = (e as CustomEvent<MuscleSelectedDetail>).detail; if (d) cb.current.onPick?.(d); };
    el.addEventListener('fitzone:ready', onReady);
    el.addEventListener('fitzone:error', onError);
    el.addEventListener('fitzone:muscle-selected', onSel);
    viewer.current = anatomy.createAnatomyViewer(el, {
      model: initial.current.model, view: initial.current.view, autoHighlight: false,
      names: initial.current.names ?? DEFAULT_NAMES, labelPosition: 'top-left', labels: VIEWER_LABELS,
    });
    return () => {
      el.removeEventListener('fitzone:ready', onReady);
      el.removeEventListener('fitzone:error', onError);
      el.removeEventListener('fitzone:muscle-selected', onSel);
      // dispose() frees three.js resources and removes the canvas, but the browser keeps the WebGL context until
      // garbage collection (Chrome allows ~16 live ones). Release it now so leaving and re-entering never piles up.
      const canvas = el.querySelector('canvas');
      viewer.current?.dispose();
      viewer.current = null;
      releaseContext(canvas);
    };
  }, [attempt]);

  useEffect(() => { if (status === 'ready') viewer.current?.setModel(model); }, [model, status]);
  useEffect(() => { if (status === 'ready' && names) viewer.current?.setNames(names); }, [names, status]);
  useEffect(() => {
    const v = viewer.current;
    if (status !== 'ready' || !v) return;
    if (meshes) {
      const r = v.highlightMesh(meshes);
      cb.current.onUnknownMeshes?.(r.unknown);
    } else if (highlight?.ids.length) v.highlight(highlight.ids, { related: highlight.related ?? [] });
    else v.clearHighlight();
  }, [highlight, meshes, status, model]);

  const pickView = (v: BodyView) => { setView(v); viewer.current?.setView(v); };
  const viewRef = useRef(view);
  useEffect(() => { viewRef.current = view; });
  useEffect(() => {
    if (status !== 'ready' || !showFrom?.length || showFrom.includes(viewRef.current)) return;
    const to = showFrom[0];
    setView(to);
    viewer.current?.setView(to);
  }, [showFrom, status]);

  return (
    <div className="pv">
      <div className="pv-stage" ref={stage} />
      <div className="pv-bar" ref={bar}>
        <div className="pv-seg" role="group" aria-label={t('common.view_label_preview')}>
          {VIEWS.map((v) => (
            <button key={v} type="button" aria-pressed={v === view} onClick={() => pickView(v)}>{viewLabel(v)}</button>
          ))}
        </div>
        <p className="pv-cap" aria-live="polite" hidden={!caption}>{caption}</p>
      </div>
      {status === 'loading' && (
        <div className="s3-cover" role="status"><Icon name="view_in_ar" /><p>{ts('model_3d_loading')}…</p></div>
      )}
      {status === 'error' && (
        <div className="s3-cover">
          <Icon name="error" />
          <p className="cover-title">{ts('model_3d_error_title')}</p>
          <p>{t('common.preview_engine_body')}</p>
          <button type="button" className="btn btn-secondary" onClick={() => { setStatus('loading'); setAttempt((n) => n + 1); }}><Icon name="refresh" />{ts('reload')}</button>
        </div>
      )}
    </div>
  );
}
