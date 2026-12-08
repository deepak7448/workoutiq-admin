import type { Metadata } from 'next';
import { FoodEditorScreen } from '@/features/nutrition/components/FoodEditorScreen';
import { t } from '@/shared/copy';

export const metadata: Metadata = { title: t('nutrition.title') };

/* The id is untrusted URL input: it is only passed to the API (which answers not_found for unknown ids). */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FoodEditorScreen id={safeDecode(id)} />;
}

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
