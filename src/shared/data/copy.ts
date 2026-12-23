/* Strings the whole app needs on first load: admin copy, shared state strings, the slow-line threshold and the 3D
   canvas labels. */
import copyAdminJson from '@/data/copy_admin.json';
import copyExploreJson from '@/data/copy_explore.json';
import copyStatesJson from '@/data/copy_states.json';

export const COPY_ADMIN = copyAdminJson;
export type CopyAdmin = typeof copyAdminJson;

/** copy_states.json: shared state strings (3D cover lines). */
export const COPY_STATES = copyStatesJson.strings as Record<string, string>;
/** How long a load runs before "Still loading" shows (shared with the prototypes and the phone). */
export const SLOW_LINE_AFTER_MS: number = copyStatesJson.simulation.slow_line_after_ms;

/** copy_explore.json viewer_labels: every string the 3D module draws (shared with the phone so they can't drift). */
export const VIEWER_LABELS = copyExploreJson.viewer_labels as Record<string, string>;

/** copy_explore.json strings (view / layer labels shared with the phone's Explore screen). */
export const EXPLORE_STRINGS = copyExploreJson.strings as Record<string, string>;
