/* Strings the whole app needs on first load: admin copy, shared state strings + the connection simulation config,
   and the 3D canvas labels. Kept apart from the content data so the shell's bundle stays small. */
import copyAdminJson from '@/data/copy_admin.json';
import copyExploreJson from '@/data/copy_explore.json';
import copyStatesJson from '@/data/copy_states.json';
import type { SimulationMode } from '@/shared/types/data';

export const COPY_ADMIN = copyAdminJson;
export type CopyAdmin = typeof copyAdminJson;

/** copy_states.json: shared state strings (3D cover lines) and the connection simulation config. */
export const COPY_STATES = copyStatesJson.strings as Record<string, string>;
export const SIMULATION = copyStatesJson.simulation as unknown as {
  default: SimulationMode['id'];
  slow_line_after_ms: number;
  modes: SimulationMode[];
};

/** copy_explore.json viewer_labels: every string the 3D module draws (shared with the phone so they can't drift). */
export const VIEWER_LABELS = copyExploreJson.viewer_labels as Record<string, string>;

/** copy_explore.json strings (body model / layer labels shared with the phone's Explore screen). */
export const EXPLORE_STRINGS = copyExploreJson.strings as Record<string, string>;
