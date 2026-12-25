/* The pager's range line ("1–25 of 132") for page `page` of a server-paged table (25 rows a page). */
import { t } from '@/shared/copy';
import { PAGE_SIZE } from '@/shared/hooks/usePages';

export const rangeText = (total: number, page = 1) =>
  t('pagination.range', { start: (page - 1) * PAGE_SIZE + 1, end: Math.min(total, page * PAGE_SIZE), total });
