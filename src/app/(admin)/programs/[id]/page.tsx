import type { Metadata } from 'next';
import { ProgramEditorScreen } from '@/features/programs/components/ProgramEditorScreen';
import { t } from '@/shared/copy';

export const metadata: Metadata = { title: t('programs.title') };

/* The id is untrusted URL input: it is only passed to the API (which answers not_found for unknown ids). */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProgramEditorScreen id={safeDecode(id)} />;
}

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
