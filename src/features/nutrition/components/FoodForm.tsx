'use client';
/* The food editor (new and edit, prototype 9a / 9b). Values per 100 g are estimates (tagged in the header; the
   Source field says where they come from). Validation on submit, then live; the kcal-vs-macros check is a warning
   under Energy, never a block. Delete (danger, confirmed) lives in the screen header; see FoodEditorScreen. */
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type FormEvent } from 'react';
import { t } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { useInvalidToast } from '@/shared/hooks/useInvalidToast';
import { getApi } from '@/shared/lib/api';
import { fieldTexts, msgText } from '@/shared/lib/api/msg';
import { useGuardedNavigate, useUnsavedChanges } from '@/shared/store/navGuard';
import { useToast } from '@/shared/store/toast';
import { Button, IconButton } from '@/shared/ui/Button';
import { CheckboxGroup } from '@/shared/ui/Choice';
import { FieldError, SelectField, TextAreaField, TextField, type Option } from '@/shared/ui/Field';
import { ErrorSummary } from '@/shared/ui/States';
import { SaveBar } from '@/shared/ui/SaveBar';
import type { Food } from '@/shared/types/data';
import { FormIntro } from '@/shared/ui/FormIntro';
import { errorTarget, fid, foodReducer, initFood, kcalWarning, MACRO_FIELDS, MACRO_MAX, toFoodInput, validateFoodDraft, type FoodAction, type FoodTextField } from '../lib/foodDraft';

const EMPTY: Record<string, string> = {};

interface Props { food: Food | null; others: Pick<Food, 'id' | 'display_name'>[]; categories: Option[]; dietOptions: Option[] }

export function FoodForm({ food, others, categories, dietOptions }: Props) {
  const isNew = food == null;
  const router = useRouter();
  const leave = useGuardedNavigate();
  const toast = useToast();
  const invalidToast = useInvalidToast();
  const gramsLabel = t('nutrition.fields.portion_grams');
  const [state, rawDispatch] = useReducer(foodReducer, { food, gramsLabel }, initFood);
  const d = state.draft;
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>(EMPTY);
  const save = useAction('food-save');
  useUnsavedChanges(state.dirty);
  const dispatch = useCallback((a: FoodAction) => { setServerErrors(EMPTY); rawDispatch(a); }, []);

  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    if (!focusNext.current) return;
    document.getElementById(focusNext.current)?.focus();
    focusNext.current = null;
  });

  const selfId = food?.id ?? null;
  const errors = useMemo(() => {
    const live = submitted ? fieldTexts(validateFoodDraft(d, others, selfId)) : EMPTY;
    return serverErrors === EMPTY ? live : { ...serverErrors, ...live };
  }, [submitted, d, others, selfId, serverErrors]);
  const summary = useMemo(() => Object.entries(errors).map(([field, text]) => ({ field, target: errorTarget(field), text })), [errors]);
  const warn = useMemo(() => kcalWarning(d), [d]);
  const macroLabel = { kcal: t('nutrition.fields.kcal'), protein_g: t('nutrition.fields.protein_g'), carbs_g: t('nutrition.fields.carbs_g'), fat_g: t('nutrition.fields.fat_g') };
  const set = (field: FoodTextField) => (e: { target: { value: string } }) => dispatch({ type: 'set', field, value: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const er = fieldTexts(validateFoodDraft(d, others, selfId));
    const first = Object.keys(er)[0];
    if (first) { invalidToast(er, errorTarget(first)); return; }
    const input = toFoodInput(d);
    const r = await save.run((signal) => (isNew ? getApi().foods.create(input, { signal }) : getApi().foods.update(food.id, input, { signal })), { kind: 'save', label: t('common.save') });
    if (r.ok) {
      toast.show(t('nutrition.toast_saved'), 'success', { key: 'food-saved' });
      setSubmitted(false);
      rawDispatch({ type: 'reset', food: r.data, gramsLabel });
      if (isNew) router.push(`/nutrition/${encodeURIComponent(r.data.id)}`);
    } else if (r.error.kind === 'validation' && r.error.fields) {
      const se = fieldTexts(r.error.fields);
      setServerErrors(se);
      const k = Object.keys(se)[0];
      invalidToast(se, k ? errorTarget(k) : undefined);
    } else if (r.error.msg) toast.show(msgText(r.error.msg), 'error', { key: 'act:food-save' });
  };

  return (
    <>
      <FormIntro>
        <p className="cap">{t('common.required_legend')}</p>
        {summary.length > 0 && <ErrorSummary errors={summary} />}
      </FormIntro>
      <form noValidate onSubmit={submit} data-form="food">
        <div className="form-grid">
          <TextField id={fid('display_name')} label={t('nutrition.fields.display_name')} required value={d.display_name} onChange={set('display_name')} error={errors.display_name} maxLength={80} />
          <TextField id={fid('hindi_name')} label={t('nutrition.fields.hindi_name')} value={d.hindi_name} onChange={set('hindi_name')} maxLength={80} />
          <SelectField id={fid('category')} label={t('nutrition.fields.category')} required options={categories} value={d.category} onChange={set('category')} error={errors.category} />
          <TextField id={fid('state')} label={t('nutrition.fields.state')} help={t('nutrition.fields.state_helper')} value={d.state} onChange={set('state')} maxLength={60} />
          <div className="full form-grid-4">
            {MACRO_FIELDS.map((k) => (
              <TextField key={k} id={fid(k)} label={macroLabel[k]} required type="number" inputMode="decimal" min={0} max={MACRO_MAX[k]} step="0.1"
                value={d[k]} onChange={set(k)} error={errors[k]} warning={k === 'kcal' && warn ? msgText(warn) : undefined} />
            ))}
          </div>
          {errors.macros && <div className="full"><FieldError id={`${fid('macros')}-e`}>{errors.macros}</FieldError></div>}

          <fieldset className="fs full" id={fid('portions')} tabIndex={-1}>
            <legend>{t('nutrition.fields.portions')}</legend>
            <div className="portions">
              {d.portions.map((p, i) => (
                <div className="portion-row" key={p.key}>
                  <TextField id={fid(`portions.${i}.label`)} label={t('nutrition.fields.portion_label')} required value={p.label} maxLength={60}
                    error={errors[`portions.${i}.label`]} onChange={(e) => dispatch({ type: 'portion', index: i, field: 'label', value: e.target.value })} />
                  <TextField id={fid(`portions.${i}.grams`)} label={t('nutrition.fields.portion_grams')} required type="number" inputMode="decimal" min={1} max={1000}
                    value={p.grams} error={errors[`portions.${i}.grams`]} onChange={(e) => dispatch({ type: 'portion', index: i, field: 'grams', value: e.target.value })} />
                  {d.portions.length > 1 && (
                    <IconButton icon="close" className="portion-rm" label={t('nutrition.fields.remove_portion', { name: p.label || String(i + 1) })}
                      onClick={() => { dispatch({ type: 'remove_portion', index: i }); focusNext.current = fid('portions'); }} />
                  )}
                </div>
              ))}
            </div>
            <div className="sec-sm">
              <Button size="sm" icon="add" onClick={() => { dispatch({ type: 'add_portion' }); focusNext.current = fid(`portions.${d.portions.length}.label`); }}>{t('nutrition.fields.add_portion')}</Button>
            </div>
          </fieldset>

          <CheckboxGroup id={fid('diet_tags')} legend={t('nutrition.fields.diet_tags')} required options={dietOptions} value={d.diet_tags} error={errors.diet_tags}
            onChange={(v) => dispatch({ type: 'diet', value: dietOptions.map((o) => o.value).filter((x) => v.includes(x)) as Food['diet_tags'] })} />
          <TextAreaField id={fid('source')} label={t('nutrition.fields.source')} required help={t('nutrition.fields.source_helper')} value={d.source} onChange={set('source')} error={errors.source} maxLength={600} />
        </div>
        <SaveBar status={save.statusSlot}>
          <Button variant="quiet" onClick={() => leave('/nutrition')}>{t('common.cancel')}</Button>
          <Button type="submit" variant="primary" icon="save" {...save.buttonProps}>{t('common.save')}</Button>
        </SaveBar>
      </form>
    </>
  );
}
