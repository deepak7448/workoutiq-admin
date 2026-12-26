/* Why an exercise action didn't go through, in the single action's own words: the same sentence for a row's ⋯ menu
   and for each blocked row of a bulk action (API.md §19: a blocked bulk id carries the single call's error). */
import { t } from '@/shared/copy';
import type { ApiError } from '@/shared/lib/api';
import { msgText } from '@/shared/lib/api/msg';

export function blockedText(err: ApiError): string {
  if (err.kind === 'not_found') return t('common.not_found');
  // publishing an incomplete exercise: the edit screen lists the fields
  if (err.kind === 'validation') return t('exercises.publish_incomplete');
  return err.msg ? msgText(err.msg) : t('exercises.bulk.blocked_other');
}
