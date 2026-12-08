import type { Metadata } from 'next';
import { ProgramsScreen } from '@/features/programs/components/ProgramsScreen';
import { t } from '@/shared/copy';

export const metadata: Metadata = { title: t('programs.title') };

export default function Page() {
  return <ProgramsScreen />;
}
