'use client';
/* /nutrition/new and /nutrition/[id]: one cancellable query for the food, the other foods' names (unique-name rule),
   the categories / diet tags and whether a featured slot uses it (that blocks Delete, as in the prototype: the
   blocked dialog explains instead of the confirm). Editor, or the read-only view for a role without edit. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Can, NoCreateNote, useCan } from '@/features/auth/components/Can';
import { t } from '@/shared/copy';
import { PageHeader } from '@/shared/layout/PageHeader';
import { getApi } from '@/shared/lib/api';
import { msgText } from '@/shared/lib/api/msg';
import { useQuery } from '@/shared/lib/api/query';
import { human } from '@/shared/lib/format';
import { useToast } from '@/shared/store/toast';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { Dialog } from '@/shared/ui/Dialog';
import { LinkButton } from '@/shared/ui/LinkButton';
import { NotFoundState, LoadState } from '@/shared/ui/States';
import { Tag } from '@/shared/ui/Tag';
import type { FeaturedItem, Food } from '@/shared/types/data';
import { featuredBlock } from '../lib/foodDraft';
import { FoodForm } from './FoodForm';
import { FoodReadOnly } from './FoodReadOnly';

interface EditorData {
  food: Food | null;
  others: Pick<Food, 'id' | 'display_name'>[];
  categories: { value: string; label: string }[];
  dietOptions: { value: string; label: string }[];
  featured: FeaturedItem | null;
}

const listCrumb = () => ({ label: t('nutrition.title'), href: '/nutrition' });

export function FoodEditorScreen({ id }: { id: string | null }) {
  const canCreate = useCan('nutrition', 'create');
  const canEdit = useCan('nutrition', id ? 'edit' : 'create');
  const blocked = !id && !canCreate;
  const router = useRouter();
  const toast = useToast();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [blockedMsg, setBlockedMsg] = useState('');
  const q = useQuery<EditorData>(blocked ? null : `nutrition:editor:${id ?? '+new'}`, async (api, signal) => {
    const [foods, lookups, featured] = await Promise.all([api.foods.list({ signal }), api.lookups({ signal }), id ? api.featured.list({ signal }) : Promise.resolve([])]);
    const food = id ? await api.foods.get(id, { signal }) : null;
    return {
      food,
      others: foods.map((f) => ({ id: f.id, display_name: f.display_name })),
      categories: lookups.foodCategories.map((c) => ({ value: c, label: human(c) })),
      dietOptions: lookups.dietTags.map((v) => ({ value: v, label: human(v) })),
      featured: id ? featuredBlock(featured, id, lookups.today) : null,
    };
  });

  if (blocked) {
    return (
      <div className="screen">
        <PageHeader title={t('nutrition.new_title')} crumbs={[listCrumb(), { label: t('nutrition.new_title') }]} />
        <NoCreateNote area="nutrition" />
      </div>
    );
  }
  if (q.status === 'error' && q.error?.kind === 'not_found') {
    return (
      <div className="screen">
        <PageHeader title={t('nutrition.title')} crumbs={[listCrumb(), { label: t('nutrition.title') }]} />
        <NotFoundState area="nutrition" back="/nutrition" />
      </div>
    );
  }

  const food = q.data?.food ?? null;
  const name = food?.display_name ?? '';
  const title = !id ? t('nutrition.new_title') : !food ? t('nutrition.title') : canEdit ? t('nutrition.edit_title', { name }) : name;
  const askDelete = () => {
    const fe = q.data?.featured;
    if (fe) setBlockedMsg(msgText({ key: 'nutrition.delete_blocked_featured', params: { name, start: fe.start, end: fe.end } }));
    else setConfirmDelete(true);
  };

  return (
    <div className="screen">
      <PageHeader title={title} crumbs={[listCrumb(), { label: title }]} tags={<Tag>{t('nutrition.estimate_tag')}</Tag>}
        actions={food && <Can area="nutrition" action="delete"><Button variant="danger" icon="delete" onClick={askDelete}>{t('common.delete')}</Button></Can>} />
      <LoadState q={q} area="nutrition" shape="form">
        {(data) => (data.food && !canEdit
          ? <FoodReadOnly food={data.food} />
          : <FoodForm key={id ?? 'new'} food={data.food} others={data.others} categories={data.categories} dietOptions={data.dietOptions} />)}
      </LoadState>

      {food && (
        <ConfirmDialog open={confirmDelete} id="food-delete" danger title={t('nutrition.delete_title', { name })} body={t('nutrition.delete_body')}
          confirmLabel={t('nutrition.delete_confirm')} onCancel={() => setConfirmDelete(false)}
          run={(signal) => getApi().foods.delete(food.id, { signal })}
          onDone={() => { setConfirmDelete(false); toast.show(t('nutrition.toast_deleted'), 'success', { key: 'food-deleted' }); router.push('/nutrition'); }}
          onError={(e) => { setConfirmDelete(false); if (e.msg) setBlockedMsg(msgText(e.msg)); }} />
      )}
      <Dialog open={blockedMsg !== ''} alert title={t('nutrition.delete_title', { name })} onClose={() => setBlockedMsg('')} description={blockedMsg}
        actions={<>
          <Button variant="quiet" onClick={() => setBlockedMsg('')}>{t('common.close')}</Button>
          <LinkButton href="/featured" icon="star">{t('common.go_to', { area: t('nav.featured') })}</LinkButton>
        </>} />
    </div>
  );
}
