/* An exercise's media at a glance: a picture icon and a video icon, each read out with its slot's status ("Image:
   Ready"). A slot without a file (pending, failed) is drawn muted, so the state never rests on the icon alone. */
import { t, tk } from '@/shared/copy';
import type { AdminExercise, MediaKind } from '@/shared/types/admin';
import { Icon } from '@/shared/ui/Icon';

const ICON = { image: 'image', video: 'play_arrow' } as const;

export function MediaIcons({ media }: { media: AdminExercise['media'] }) {
  return (
    <span className="media-icons">
      {(['image', 'video'] as MediaKind[]).map((kind) => {
        const status = media[kind].status;
        const label = t('exercises.media_slot', { slot: tk(`media.slot_${kind}`), status: tk(`media.status_${status}`) });
        return <span key={kind} className={status === 'ready' ? undefined : 'muted'} title={label}><Icon name={ICON[kind]} label={label} /></span>;
      })}
    </span>
  );
}
