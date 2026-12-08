import type { Metadata } from 'next';
import { NutritionScreen } from '@/features/nutrition/components/NutritionScreen';
import { t } from '@/shared/copy';

export const metadata: Metadata = { title: t('nutrition.title') };

export default function Page() {
  return <NutritionScreen />;
}
