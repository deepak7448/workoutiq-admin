/* How a food's category and diet tags look (user mockup 2026-12-26): one line icon and one fixed tone each, so a
   colour always means the same thing; the text is always next to the icon, so nothing rests on colour alone.
   Categories are the ids in fitzone-design/data/foods.json; one we don't know yet gets the plate icon in neutral. */
import { tk } from '@/shared/copy';
import type { IconName, Tone } from '@/shared/ui/Icon';
import type { DietTag } from '@/shared/types/data';

export interface Look { icon: IconName; tone: Tone }

export const CATEGORY_LOOK: Record<string, Look> = {
  vegetable: { icon: 'carrot', tone: 'green' },
  fruit: { icon: 'apple', tone: 'red' },
  legume: { icon: 'bean', tone: 'violet' },
  grain: { icon: 'wheat', tone: 'gold' },
  nuts: { icon: 'nut', tone: 'gold' },
  dairy: { icon: 'milk', tone: 'accent' },
  dairy_alternative: { icon: 'glass_water', tone: 'accent' },
  fish: { icon: 'fish', tone: 'accent' },
  meat: { icon: 'meat', tone: 'red' },
  egg: { icon: 'egg', tone: 'gold' },
  fat: { icon: 'droplet', tone: 'gold' },
};
const UNKNOWN_CATEGORY: Look = { icon: 'restaurant', tone: 'neutral' };
export const categoryLook = (category: string): Look => CATEGORY_LOOK[category] ?? UNKNOWN_CATEGORY;

export const DIET_TAGS: readonly DietTag[] = ['veg', 'vegan', 'egg', 'non_veg'];
export const DIET_LOOK: Record<DietTag, Look> = {
  veg: { icon: 'leaf', tone: 'green' },
  vegan: { icon: 'sprout', tone: 'violet' },
  egg: { icon: 'egg', tone: 'gold' },
  non_veg: { icon: 'meat', tone: 'red' },
};
export const dietLabel = (tag: DietTag): string => tk(`nutrition.diet.${tag}`);
