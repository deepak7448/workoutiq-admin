'use client';
/* /programs/new and /programs/[id]: loads the program (when editing), the exercise list (names, draft state and
   defaults, indexed by id once) and the workout categories in one cancellable query, then shows the editor, or the
   read-only view for a role without edit. A role without create sees the no-create note on /programs/new. */
import { useMemo } from 'react';
import { NoCreateNote, useCan } from '@/features/auth/components/Can';
import { t } from '@/shared/copy';
import { PageHeader } from '@/shared/layout/PageHeader';
import { useQuery } from '@/shared/lib/api/query';
import { human } from '@/shared/lib/format';
import { NotFoundState, LoadState } from '@/shared/ui/States';
import { StatusTag } from '@/shared/ui/Tag';
import type { AdminProgram } from '@/shared/types/admin';
import { toExerciseLite, type ExerciseLite } from '../lib/draft';
import { AccessTag } from './AccessTag';
import { ProgramForm } from './ProgramForm';
import { ProgramReadOnly } from './ProgramReadOnly';

interface EditorData { program: AdminProgram | null; exercises: ExerciseLite[]; categories: { value: string; label: string }[] }

const LEVEL_OPTIONS = ['beginner', 'intermediate', 'advanced'].map((v) => ({ value: v, label: human(v) }));
const listCrumb = () => ({ label: t('programs.title'), href: '/programs' });

export function ProgramEditorScreen({ id }: { id: string | null }) {
  const canCreate = useCan('programs', 'create');
  const canEdit = useCan('programs', id ? 'edit' : 'create');
  const blocked = !id && !canCreate;
  const q = useQuery<EditorData>(blocked ? null : `programs:editor:${id ?? '+new'}`, async (api, signal) => {
    const [program, exercises, lookups] = await Promise.all([
      id ? api.programs.get(id, { signal }) : Promise.resolve(null),
      api.exercises.all({ signal }),
      api.lookups({ signal }),
    ]);
    return { program, exercises: exercises.map(toExerciseLite), categories: lookups.workoutCategories.map((c) => ({ value: c.id, label: c.name })) };
  });
  const exercises = q.data?.exercises;
  const exById = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, e])), [exercises]);
  const exOptions = useMemo(() => (exercises ?? []).map((e) => ({ value: e.id, label: e.draft ? `${e.name} (${t('common.draft_tag')})` : e.name })), [exercises]);

  if (blocked) {
    return (
      <div className="screen">
        <PageHeader title={t('programs.new_title')} crumbs={[listCrumb(), { label: t('programs.new_title') }]} />
        <NoCreateNote area="programs" />
      </div>
    );
  }
  if (q.status === 'error' && q.error?.kind === 'not_found') {
    return (
      <div className="screen">
        <PageHeader title={t('programs.title')} crumbs={[listCrumb(), { label: t('programs.edit_title', { name: id ?? '' }) }]} />
        <NotFoundState area="programs" back="/programs" />
      </div>
    );
  }
  const p = q.data?.program ?? null;
  const title = !id ? t('programs.new_title') : !p ? t('programs.title') : canEdit ? t('programs.edit_title', { name: p.name }) : p.name;
  const tags = q.data && (p ? <><StatusTag status={p.status} /><AccessTag access={p.access} /></> : <StatusTag status="draft" />);
  const header = { title, crumbs: [listCrumb(), { label: title }], tags };
  // The form owns the header once loaded, so its status actions sit in the header next to the title.
  if (q.status === 'ok' && q.data && (!q.data.program || canEdit)) {
    return (
      <div className="screen">
        <ProgramForm key={id ?? 'new'} header={header} program={q.data.program} exById={exById} exOptions={exOptions} categories={q.data.categories} levelOptions={LEVEL_OPTIONS} />
      </div>
    );
  }
  return (
    <div className="screen">
      <PageHeader {...header} />
      <LoadState q={q} area="programs" shape="form">
        {(data) => data.program && (
          <ProgramReadOnly program={data.program} exById={exById} categoryName={data.categories.find((c) => c.value === data.program?.category_id)?.label ?? ''} />
        )}
      </LoadState>
    </div>
  );
}
