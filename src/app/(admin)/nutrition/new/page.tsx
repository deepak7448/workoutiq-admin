import type { Metadata } from 'next';
import { FoodEditorScreen } from '@/features/nutrition/components/FoodEditorScreen';
import { t } from '@/shared/copy';

export const metadata: Metadata = { title: t('nutrition.new_title') };

export default function Page() {
  return <FoodEditorScreen id={null} />;
}
