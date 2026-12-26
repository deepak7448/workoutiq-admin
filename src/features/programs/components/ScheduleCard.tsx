'use client';
/* The week card of the program editor (user mockup 2026-12-26): one tile per day: the day over its routine (or Rest),
   highlighted when it has one. Each tile is a SelectMenu of Rest and the plan's routines, named by the full day
   ("Monday"). The fieldset is the schedule error's focus target. */
import { memo, useMemo, type Dispatch } from 'react';
import { t, tk } from '@/shared/copy';
import { Card } from '@/shared/ui/Card';
import { FieldError, type Option } from '@/shared/ui/Field';
import { SelectMenu } from '@/shared/ui/SelectMenu';
import type { ScheduleDay } from '@/shared/types/data';
import { fid, type EditorAction } from '../lib/draft';

interface Props { schedule: ScheduleDay[]; routineOptions: Option[]; error?: string; dispatch: Dispatch<EditorAction> }

function ScheduleCardImpl({ schedule, routineOptions, error, dispatch }: Props) {
  const errId = `${fid('schedule')}-e`;
  const routineName = useMemo(() => new Map(routineOptions.map((o) => [o.value, o.label])), [routineOptions]);
  return (
    <Card className="prog-card" icon="calendar_month" title={t('programs.fields.schedule')} titleId="prog-schedule-t">
      <fieldset className="fs" id={fid('schedule')} tabIndex={-1} aria-labelledby="prog-schedule-t"
        aria-invalid={error ? true : undefined} aria-describedby={error ? errId : undefined}>
        <div className="day-tiles">
          {schedule.map((day, i) => {
            const name = day.routine_id ? routineName.get(day.routine_id) : undefined;
            return (
              <SelectMenu key={day.day} id={fid(`schedule.${i}.routine_id`)} aria-label={tk(`programs.fields.day_name_${day.day}`)}
                className={name ? 'sel-tile is-on' : 'sel-tile'} placeholder={t('programs.fields.rest_day')} options={routineOptions}
                value={day.routine_id ?? ''} onChange={(v) => dispatch({ type: 'day', index: i, routineId: v || null })}>
                <span className="sel-tile-h" aria-hidden="true">{tk(`programs.fields.day_${day.day}`)}</span>
                <span className="sel-tile-v">{name ?? t('programs.fields.rest_day')}</span>
              </SelectMenu>
            );
          })}
        </div>
        {error && <FieldError id={errId}>{error}</FieldError>}
      </fieldset>
    </Card>
  );
}

export const ScheduleCard = memo(ScheduleCardImpl);
