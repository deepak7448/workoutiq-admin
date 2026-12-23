/* The anatomy screens' URLs: the body (muscle -> meshes, with the 3D preview) and the manifest. ?muscle= selects a
   row on the body screen; it is untrusted and checked against the muscle list by the screen. */
export type AnatomyTab = 'body' | 'manifest';

export const TAB_PATHS: Record<AnatomyTab, string> = { body: '/anatomy', manifest: '/anatomy/manifest' };

const ID_RX = /^[a-z][a-z0-9_]{0,63}$/;

interface ParamsLike { get(name: string): string | null }

/** A well-formed muscle id from ?muscle=, else null. */
export function muscleParam(sp: ParamsLike | null | undefined): string | null {
  const mu = sp?.get('muscle') ?? '';
  return ID_RX.test(mu) ? mu : null;
}

export const bodyHref = (muscle?: string | null) => (muscle ? `${TAB_PATHS.body}?muscle=${encodeURIComponent(muscle)}` : TAB_PATHS.body);
