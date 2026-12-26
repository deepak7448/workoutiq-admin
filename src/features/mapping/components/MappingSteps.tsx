/* The mapping page's two steps (user mockup 2026-12-26): 1 Choose an exercise, 2 Map muscles, joined by a line.
   Step 1 is current until an exercise is chosen; then step 2 is current and step 1 shows a check. */
import { t } from '@/shared/copy';
import { Icon } from '@/shared/ui/Icon';

const STEPS = [
  { title: 'mapping.choose_exercise', lead: 'mapping.step_choose_lead' },
  { title: 'mapping.step_map_title', lead: 'mapping.step_map_lead' },
] as const;

export function MappingSteps({ chosen }: { chosen: boolean }) {
  const current = chosen ? 1 : 0;
  return (
    <ol className="steps" aria-label={t('mapping.steps_label')}>
      {STEPS.map((step, i) => {
        const done = i < current;
        return (
          <li key={step.title} className="step" data-state={done ? 'done' : i === current ? 'current' : undefined}
            aria-current={i === current ? 'step' : undefined}>
            {/* the list already numbers the steps for assistive tech */}
            <span className="step-n" aria-hidden="true">{done ? <Icon name="check" /> : i + 1}</span>
            <span className="step-text">
              <b className="step-title">{t(step.title)}{done && <span className="sr-only"> {t('mapping.step_done_sr')}</span>}</b>
              <span className="step-lead">{t(step.lead)}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
