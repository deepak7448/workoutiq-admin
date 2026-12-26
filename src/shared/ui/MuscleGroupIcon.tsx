/* Muscle-group icons in a tinted tile (Muscles & groups cards, user mockup 2026-12-25). Our own line drawings, one per
   built-in spec §6 group, in the Lucide style of Icon.tsx (24×24, currentColor stroke, round ends, no fill). Each
   built-in group keeps one tone wherever it shows, so a colour always means the same group; neighbours in the list
   order differ. Custom groups (made in the admin) and unknown ids get the generic body icon in neutral. */
import { IconTile, type Tone } from './Icon';

interface GroupLook { tone: Tone; paths: string[] }

const GROUPS: Record<string, GroupLook> = {
  // neckline, torso sides, breastbone and the two chest plates
  chest: { tone: 'red', paths: ['M9 3c.5 1.5 1.5 2 3 2s2.5-.5 3-2', 'M9 3 4.5 5.5C3.5 9 3.5 15 5 21', 'M15 3l4.5 2.5c1 3.5 1 9.5-.5 15.5', 'M12 5v6.5', 'M5 8.5c2 4 5 4.5 7 3 2 1.5 5 1 7-3'] },
  // the torso from behind: spine and the V of the lats
  back: { tone: 'accent', paths: ['M9 3c.5 1.5 1.5 2 3 2s2.5-.5 3-2', 'M9 3 4.5 5.5C3.5 9 3.5 15 5 21', 'M15 3l4.5 2.5c1 3.5 1 9.5-.5 15.5', 'M12 5v15', 'M5 8.5c1 4 3 7 5.5 9', 'M19 8.5c-1 4-3 7-5.5 9'] },
  // head, shoulder line and both shoulder caps
  shoulders: { tone: 'violet', paths: ['M12 2.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z', 'M3 20v-6a6 6 0 0 1 6-6h6a6 6 0 0 1 6 6v6', 'M3 14.5c2.5 0 4.2-2 4.5-6', 'M21 14.5c-2.5 0-4.2-2-4.5-6', 'M7.5 14v6M16.5 14v6'] },
  // an arm bent at the elbow with the biceps raised, fist up
  arms: { tone: 'gold', paths: ['M3 18h10a4 4 0 0 0 3.9-4.9L15.8 7', 'M3 12.5c1.5-3 6.5-3.5 8.5-.8l.8-4.7', 'M14 2.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4z'] },
  // a closed fist on a forearm that widens below the wrist
  forearms: { tone: 'green', paths: ['M9 2.5h6a1.5 1.5 0 0 1 1.5 1.5v3a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V4A1.5 1.5 0 0 1 9 2.5z', 'M10.5 2.5V5M13.5 2.5V5', 'M10.2 9.5c-2.5 3-3 6.5-2 11.5', 'M13.8 9.5c2.5 3 3 6.5 2 11.5'] },
  // the six-pack grid
  core: { tone: 'gold', paths: ['M10 3h4a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z', 'M12 3v18', 'M6 9h12M6 15h12'] },
  // hips and the two buttocks, seen from behind
  glutes: { tone: 'violet', paths: ['M5 4c.5 3 0 5-1 8-1 4 1 7.5 4.5 7.5 2 0 3.5-1 3.5-3', 'M19 4c-.5 3 0 5 1 8 1 4-1 7.5-4.5 7.5-2 0-3.5-1-3.5-3', 'M12 10v6.5'] },
  // both legs from the front, knees marked
  legs: { tone: 'red', paths: ['M6.5 2c-1 6 0 12 1 19H11l1-11 1 11h3.5c1-7 2-13 1-19', 'M7.8 12.5h2.5M13.7 12.5h2.5'] },
  // a lower leg from the side: straight shin, rounded calf, foot
  calves: { tone: 'accent', paths: ['M13 2v16l6 2.5V21H9.5c-.5-1.5-.4-3 0-4.5C10.5 12 4 9 7.5 2'] },
};

/** The group's tone (a tinted tag shows the group in the same colour as its tile). */
export const groupTone = (id: string): Tone => GROUPS[id]?.tone ?? 'neutral';

/** The group's icon in its tone tile (decorative: the group name is always next to it). */
export function MuscleGroupTile({ id }: { id: string }) {
  const look = GROUPS[id];
  if (!look) return <IconTile name="accessibility_new" tone="neutral" />;
  return (
    <span className={`ico-tile tone-${look.tone}`}>
      <svg className="ico" data-group={id} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.85} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        {look.paths.map((d) => <path key={d} d={d} />)}
      </svg>
    </span>
  );
}
