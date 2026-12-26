/* A food's category chip and diet chips: icon + text in the tag's fixed tone (lib/foodLook). */
import { human } from '@/shared/lib/format';
import type { DietTag } from '@/shared/types/data';
import { Tag } from '@/shared/ui/Tag';
import { categoryLook, DIET_LOOK, dietLabel } from '../lib/foodLook';

export function CategoryTag({ category }: { category: string }) {
  const look = categoryLook(category);
  return <Tag icon={look.icon} tone={look.tone}>{human(category)}</Tag>;
}

export function DietTags({ tags }: { tags: DietTag[] }) {
  return (
    <span className="row-x">
      {tags.map((tag) => <Tag key={tag} icon={DIET_LOOK[tag].icon} tone={DIET_LOOK[tag].tone}>{dietLabel(tag)}</Tag>)}
    </span>
  );
}
