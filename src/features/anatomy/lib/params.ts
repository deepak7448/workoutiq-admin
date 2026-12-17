/* Anatomy screens keep their choices in the URL (?v=2&muscle=trapezius), so a draft can be linked to
   ("Review draft") and the three tabs share the version. URL params are untrusted: each one is checked and anything
   unexpected falls back to the default (the live version, no muscle). */
export type AnatomyTab = 'versions' | 'manifest' | 'mesh';

export const TAB_PATHS: Record<AnatomyTab, string> = {
  versions: '/anatomy',
  manifest: '/anatomy/manifest',
  mesh: '/anatomy/mesh-mapping',
};

export interface AnatomyParams {
  /** A picked version number; null = the live one. Unknown numbers are dropped later (against the model). */
  version: number | null;
  /** A muscle id to select on Mesh-ID mapping (checked against the muscle list by the screen). */
  muscle: string | null;
  /** Open the upload panel (the Manifest empty state's "Upload GLB"). */
  upload: boolean;
}

interface ParamsLike { get(name: string): string | null }

const ID_RX = /^[a-z][a-z0-9_]{0,63}$/;

export function parseAnatomyParams(sp: ParamsLike | null | undefined): AnatomyParams {
  const v = sp?.get('v') ?? '';
  const n = /^\d{1,4}$/.test(v) ? Number(v) : NaN;
  const mu = sp?.get('muscle') ?? '';
  return {
    version: Number.isInteger(n) && n > 0 ? n : null,
    muscle: ID_RX.test(mu) ? mu : null,
    upload: sp?.get('upload') === '1',
  };
}

/** Same-origin admin path for a tab with the given choices (defaults are left out of the URL). */
export function anatomyHref(tab: AnatomyTab, p: { version?: number | null; muscle?: string | null; upload?: boolean } = {}): string {
  const q = new URLSearchParams();
  if (tab !== 'versions' && p.version != null) q.set('v', String(p.version));
  if (tab === 'mesh' && p.muscle) q.set('muscle', p.muscle);
  if (tab === 'versions' && p.upload) q.set('upload', '1');
  const s = q.toString();
  return s ? `${TAB_PATHS[tab]}?${s}` : TAB_PATHS[tab];
}
