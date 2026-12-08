import type { Metadata } from 'next';
import { ProgramEditorScreen } from '@/features/programs/components/ProgramEditorScreen';
import { t } from '@/shared/copy';

export const metadata: Metadata = { title: t('programs.new_title') };

export default function Page() {
  return <ProgramEditorScreen id={null} />;
}
