/* The food editor's form state (pure). Numbers stay as typed text until submit; validation is the shared
   validateFood (the same rules the API runs: required, 0..max ranges, NaN, macros <= 100 g, serving grams 1..1000)
   plus the non-blocking kcal-vs-macros warning. Values are estimates per 100 g, never medical advice. */
import { featuredUse, kcalMismatch, validateFood, type FieldErrors, type FoodInput } from '@/shared/lib/domain/content';
import type { FeaturedItem, Food, Id, Portion } from '@/shared/types/data';

/** meta: a stored serving's provenance (approx / basis / flag from foods.json) and the grams it describes. It is sent
    back on save while the grams are unchanged; a serving whose grams were edited loses it (the basis no longer
    explains the new weight). */
export interface PortionDraft { key: number; id?: Id; label: string; grams: string; meta?: Pick<Portion, 'approx' | 'basis' | 'flag' | 'grams'> }
export interface FoodDraft {
  display_name: string; hindi_name: string; category: string; state: string;
  kcal: string; protein_g: string; carbs_g: string; fat_g: string;
  portions: PortionDraft[]; diet_tags: Food['diet_tags']; source: string;
}
export type FoodTextField = 'display_name' | 'hindi_name' | 'category' | 'state' | 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g' | 'source';
export const MACRO_FIELDS = ['kcal', 'protein_g', 'carbs_g', 'fat_g'] as const;
export const MACRO_MAX: Record<(typeof MACRO_FIELDS)[number], number> = { kcal: 900, protein_g: 100, carbs_g: 100, fat_g: 100 };

export interface FoodState { draft: FoodDraft; dirty: boolean; seq: number }
export type FoodAction =
  | { type: 'set'; field: FoodTextField; value: string }
  | { type: 'diet'; value: Food['diet_tags'] }
  | { type: 'portion'; index: number; field: 'label' | 'grams'; value: string }
  | { type: 'add_portion' }
  | { type: 'remove_portion'; index: number }
  | { type: 'reset'; food: Food | null; gramsLabel: string };

export function initFood({ food, gramsLabel }: { food: Food | null; gramsLabel: string }): FoodState {
  if (!food) {
    return {
      dirty: false, seq: 1,
      draft: { display_name: '', hindi_name: '', category: '', state: '', kcal: '', protein_g: '', carbs_g: '', fat_g: '', portions: [{ key: 1, id: 'g', label: gramsLabel, grams: '1' }], diet_tags: [], source: '' },
    };
  }
  const portions = food.portions.map((p, i) => ({
    key: i + 1, id: p.id, label: p.label, grams: String(p.grams), meta: { approx: p.approx, basis: p.basis, flag: p.flag, grams: p.grams },
  }));
  return {
    dirty: false, seq: portions.length,
    draft: {
      display_name: food.display_name, hindi_name: food.hindi_name ?? '', category: food.category, state: food.state ?? '',
      kcal: String(food.per_100g.kcal), protein_g: String(food.per_100g.protein_g), carbs_g: String(food.per_100g.carbs_g), fat_g: String(food.per_100g.fat_g),
      portions, diet_tags: [...food.diet_tags], source: food.source ?? '',
    },
  };
}

export function foodReducer(s: FoodState, a: FoodAction): FoodState {
  const d = s.draft;
  const next = (draft: FoodDraft, seq = s.seq): FoodState => ({ draft, dirty: true, seq });
  switch (a.type) {
    case 'reset': return initFood({ food: a.food, gramsLabel: a.gramsLabel });
    case 'set': return next({ ...d, [a.field]: a.value });
    case 'diet': return next({ ...d, diet_tags: a.value });
    case 'portion': return next({ ...d, portions: d.portions.map((p, i) => (i === a.index ? { ...p, [a.field]: a.value } : p)) });
    case 'add_portion': return next({ ...d, portions: [...d.portions, { key: s.seq + 1, label: '', grams: '' }] }, s.seq + 1);
    case 'remove_portion': return d.portions.length > 1 ? next({ ...d, portions: d.portions.filter((_, i) => i !== a.index) }) : s;
  }
}

/** The API payload. Numbers are passed as typed; validateFood (here and on the server) rejects NaN and out-of-range. */
export const toFoodInput = (d: FoodDraft): FoodInput => ({
  ...d,
  kcal: d.kcal.trim(), protein_g: d.protein_g.trim(), carbs_g: d.carbs_g.trim(), fat_g: d.fat_g.trim(),
  portions: d.portions.map((p) => {
    const keep = p.meta && Number(p.grams.trim()) === p.meta.grams;
    return { id: p.id, label: p.label, grams: p.grams.trim(), ...(keep ? { approx: p.meta?.approx, basis: p.meta?.basis, flag: p.meta?.flag } : {}) };
  }),
});

export const validateFoodDraft = (d: FoodDraft, others: Pick<Food, 'id' | 'display_name'>[], selfId: Id | null): FieldErrors =>
  validateFood(toFoodInput(d), others, selfId);

/** Warning only (not a block): energy more than 15 % away from 4/4/9 kcal per gram. */
export const kcalWarning = (d: FoodDraft) => (d.kcal.trim() === '' ? null : kcalMismatch(d));

/** The live or scheduled featured entry that blocks deleting this food. */
export const featuredBlock = (all: FeaturedItem[], id: Id, today: string) => featuredUse(all, 'nutrition_food', id, today) ?? null;

export const fid = (path: string) => `f-${path.replace(/\./g, '-')}`;
/** Error-summary target: the "macros" rule points at the protein field. */
export const errorTarget = (path: string) => (path === 'macros' ? fid('protein_g') : fid(path));
