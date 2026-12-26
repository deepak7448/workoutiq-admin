'use client';
/* The 3D preview panel (prototype p7 "pv"): one anatomy3d viewer in a stage, a view switcher, a caption line, and
   loading / error covers. three.js is only in this chunk: AnatomyPreview loads it with next/dynamic (ssr: false).
   The viewer is created once per mount and disposed on unmount (renderer, geometries, materials, listeners). */
import { useEffect, useRef, useState } from 'react';
import { t, ts } from '@/shared/copy';
import { EXPLORE_STRINGS, VIEWER_LABELS } from '@/shared/data/copy';
import { Icon } from '@/shared/ui/Icon';
import anatomy, { type AnatomyViewer, type BodyView, type MeshInfo, type MuscleSelectedDetail, type ViewSettledDetail } from './anatomy3d.js';

/** Button label for a view: the capitalised copy_explore strings (Front, Back…), as the prototype's switch uses;
    viewer_labels.view_* are lower-case canvas fragments ("turned, closest to the front"). */
export function viewLabel(v: BodyView): string {
  return EXPLORE_STRINGS[`view_${v}`] ?? v;
}

export interface AnatomyPreviewProps {
  /** Muscle ids to select (both sides) and related ids (secondary highlight). */
  highlight?: { ids: string[]; related?: string[] };
  /** Exact mesh names to select (admin mesh mapping); wins over `highlight`. */
  meshes?: string[];
  /** Line under the stage (aria-live), e.g. "Showing: Lateral deltoid". */
  caption?: string;
  /** id -> display name, from the server's muscle list (without one the 3D module shows the id in words). */
  names?: Record<string, string>;
  onPick?: (d: MuscleSelectedDetail) => void;
  /** The meshes in the loaded model (for manifest checks), once ready. */
  onMeshes?: (m: MeshInfo[]) => void;
  /** Result of applying `meshes`: names the model doesn't have. */
  onUnknownMeshes?: (names: string[]) => void;
  /** Views the current selection can be seen from (muscles.json `views`). When the body faces another way, it turns
      to the first one. Pass a memoised array: a new array re-applies. */
  showFrom?: BodyView[];
  /** A muscle to frame once loaded (Edit muscle): straight on, both sides, its region filling most of the stage clear
      of the top tag and the view switch. No caption shows with it. The view buttons still show the whole body. */
  focus?: string;
  /** A full screen button at the stage's top right (browser Fullscreen API; Escape leaves). Hidden where the browser
      doesn't allow full screen. */
  fullscreen?: boolean;
}

const VIEWS: BodyView[] = ['front', 'back', 'left', 'right'];

/** Lose a canvas's WebGL context at once (getContext returns the existing one; a different type returns null). */
function releaseContext(canvas: HTMLCanvasElement | null) {
  if (!canvas) return;
  const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
}

/** The panel's full screen state and toggle; `canFull` is false where the browser doesn't allow full screen. */
function useFullscreen(enabled: boolean) {
  const panel = useRef<HTMLDivElement>(null);
  const [isFull, setFull] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    // Escape (handled by the browser) leaves full screen too, so follow the document rather than the button
    const onChange = () => setFull(document.fullscreenElement === panel.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [enabled]);
  const toggleFull = () => {
    // a refused request (browser policy) leaves the panel in the page: nothing else to do
    if (isFull) document.exitFullscreen().catch(() => undefined);
    else panel.current?.requestFullscreen().catch(() => undefined);
  };
  return { panel, isFull, toggleFull, canFull: enabled && document.fullscreenEnabled };
}

export default function AnatomyPreviewInner({ highlight, meshes, caption, names, onPick, onMeshes, onUnknownMeshes, showFrom, focus, fullscreen = false }: AnatomyPreviewProps) {
  const stage = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const viewer = useRef<AnatomyViewer | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [view, setView] = useState<BodyView>('front');
  const [attempt, setAttempt] = useState(0);
  const cb = useRef({ onPick, onMeshes, onUnknownMeshes });
  useEffect(() => { cb.current = { onPick, onMeshes, onUnknownMeshes }; });
  const initial = useRef({ view, names, focus });
  const { panel, isFull, toggleFull, canFull } = useFullscreen(fullscreen);
  const fullLabel = t(isFull ? 'common.fullscreen_exit' : 'common.fullscreen_enter');

  // create / dispose
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const onReady = () => {
      setStatus('ready');
      const v = viewer.current;
      if (!v) return;
      // frame the body clear of the view switcher + caption bar (two rows), measured once the stage has a size; a
      // focused preview has no caption, so only the switcher's row is kept clear (no empty band under the body)
      const { focus: muscle } = initial.current;
      const st = el.getBoundingClientRect();
      const b = bar.current?.getBoundingClientRect();
      const bottom = b ? Math.ceil(st.bottom - b.top + (muscle ? 8 : b.height + 16)) : 0;
      if (b && st.height > 50) v.setFrameInsets({ top: 0, bottom });
      v.setView(initial.current.view);
      if (muscle) {
        // the module's "3D body …" tag sits at the top left; keep the muscle clear of it
        const tag = el.querySelector<HTMLElement>('.fz3d-placeholder-label');
        const insetTop = tag ? tag.offsetTop + tag.offsetHeight + 8 : 0;
        v.focusMuscle(muscle, null, { framing: 'region', straight: true, both: true, fill: 0.6, insetTop, insetBottom: bottom });
      }
      cb.current.onMeshes?.(v.listMeshes());
    };
    const onError = () => setStatus('error');
    const onSel = (e: Event) => { const d = (e as CustomEvent<MuscleSelectedDetail>).detail; if (d) cb.current.onPick?.(d); };
    // the switch shows the side the body faces after a drag turned it
    const onSettled = (e: Event) => { const d = (e as CustomEvent<ViewSettledDetail>).detail; if (d) setView(d.view); };
    el.addEventListener('fitzone:ready', onReady);
    el.addEventListener('fitzone:view-settled', onSettled);
    el.addEventListener('fitzone:error', onError);
    el.addEventListener('fitzone:muscle-selected', onSel);
    viewer.current = anatomy.createAnatomyViewer(el, {
      view: initial.current.view, autoHighlight: false,
      names: initial.current.names, labelPosition: 'top-left', labels: VIEWER_LABELS,
    });
    return () => {
      el.removeEventListener('fitzone:ready', onReady);
      el.removeEventListener('fitzone:error', onError);
      el.removeEventListener('fitzone:muscle-selected', onSel);
      el.removeEventListener('fitzone:view-settled', onSettled);
      // dispose() frees three.js resources and removes the canvas, but the browser keeps the WebGL context until
      // garbage collection (Chrome allows ~16 live ones). Release it now so leaving and re-entering never piles up.
      const canvas = el.querySelector('canvas');
      viewer.current?.dispose();
      viewer.current = null;
      releaseContext(canvas);
    };
  }, [attempt]);

  useEffect(() => { if (status === 'ready' && names) viewer.current?.setNames(names); }, [names, status]);
  useEffect(() => {
    const v = viewer.current;
    if (status !== 'ready' || !v) return;
    if (meshes) {
      const r = v.highlightMesh(meshes);
      cb.current.onUnknownMeshes?.(r.unknown);
    } else if (highlight?.ids.length) v.highlight(highlight.ids, { related: highlight.related ?? [] });
    else v.clearHighlight();
  }, [highlight, meshes, status]);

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
    <div className="pv" ref={panel}>
      <div className="pv-stage" ref={stage} />
      {canFull && (
        <button type="button" className="pv-full" aria-label={fullLabel} title={fullLabel} onClick={toggleFull}>
          <Icon name={isFull ? 'fullscreen_exit' : 'fullscreen'} />
        </button>
      )}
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
