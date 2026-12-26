'use client';
/* The food editor (new and edit; user mockup 2026-12-26): cards for basic details, nutrition per 100 g, servings,
   diet tags and source on the left, the live preview and summary on the right (FoodPreview). Values per 100 g are
   estimates (tagged in the header; Source says where they come from). Validation on submit, then live; the
   kcal-vs-macros check is a warning banner in the Nutrition card, never a block. Delete (danger, confirmed) lives in
   the screen header; see FoodEditorScreen. */
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type FormEvent } from 'react';
import { t, tk } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { useInvalidToast } from '@/shared/hooks/useInvalidToast';
import { getApi } from '@/shared/lib/api';
import { fieldTexts, msgText } from '@/shared/lib/api/msg';
import { useGuardedNavigate, useUnsavedChanges } from '@/shared/store/navGuard';
import { useToast } from '@/shared/store/toast';
import { Button, IconButton } from '@/shared/ui/Button';
import { CheckboxGroup } from '@/shared/ui/Choice';
import { Card, CardHead } from '@/shared/ui/Card';
import { FieldError, TextField, type Option } from '@/shared/ui/Field';
import { Icon } from '@/shared/ui/Icon';
import { SelectMenuField } from '@/shared/ui/SelectMenu';
import { ErrorSummary } from '@/shared/ui/States';
import { useLiveErrors } from '@/shared/hooks/useLiveErrors';
import { SaveBar } from '@/shared/ui/SaveBar';
import type { Food } from '@/shared/types/data';
import { FormIntro } from '@/shared/ui/FormIntro';
import { categoryLook } from '../lib/foodLook';
import { errorTarget, fid, foodReducer, initFood, kcalWarning, MACRO_FIELDS, MACRO_MAX, toFoodInput, validateFoodDraft, type FoodAction, type FoodTextField } from '../lib/foodDraft';
import { FoodPreview } from './FoodPreview';

const EMPTY: Record<string, string> = {};
const WARN_ID = 'food-kcal-warn';

interface Props { food: Food | null; categories: Option[]; dietOptions: Option[] }

export function FoodForm({ food, categories, dietOptions }: Props) {
  const isNew = food == null;
  const router = useRouter();
  const leave = useGuardedNavigate();
  const toast = useToast();
  const invalidToast = useInvalidToast();
  const gramsLabel = t('nutrition.fields.portion_grams');
  const [state, rawDispatch] = useReducer(foodReducer, { food, gramsLabel }, initFood);
  const d = state.draft;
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

  // live checks (useLiveErrors) with the Save check; a server error lasts until the next edit
  const live = useLiveErrors(useMemo(() => fieldTexts(validateFoodDraft(d)), [d]));
  const errors = useMemo(() => (serverErrors === EMPTY ? live.errors : { ...serverErrors, ...live.errors }), [live.errors, serverErrors]);
  // the summary lists what a Save attempt found (and keeps up as fields are fixed)
  const summary = useMemo(() => (live.attempted ? Object.entries(errors).map(([field, text]) => ({ field, target: errorTarget(field), text })) : []), [live.attempted, errors]);
  const warn = useMemo(() => kcalWarning(d), [d]);
  // each category with its icon and tone (lib/foodLook), in the button and the list
  const categoryOptions = useMemo(() => categories.map((o) => ({ ...o, ...categoryLook(o.value) })), [categories]);
  const set = (field: FoodTextField) => (e: { target: { value: string } }) => dispatch({ type: 'set', field, value: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    live.attempt();
    const er = fieldTexts(validateFoodDraft(d));
    const first = Object.keys(er)[0];
    if (first) { invalidToast(er, errorTarget(first)); return; }
    const input = toFoodInput(d);
    const r = await save.run((signal) => (isNew ? getApi().foods.create(input, { signal }) : getApi().foods.update(food.id, input, { signal })), { kind: 'save', label: t('common.save') });
    if (r.ok) {
      toast.show(t('nutrition.toast_saved'), 'success', { key: 'food-saved' });
      live.reset();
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
        {summary.length > 0 && <ErrorSummary errors={summary} />}
      </FormIntro>
      <form noValidate onSubmit={submit} onBlur={live.onBlur} data-form="food">
        {/* the mockup shows no legend; the * on labels is still explained to screen readers (WCAG 3.3.2) */}
        <p className="sr-only">{t('common.required_legend')}</p>
        <div className="food-edit">
          <div className="food-main">
            <Card className="food-card" icon="description" title={t('nutrition.sections.basic')} titleId="food-basic-t">
              <div className="form-grid">
                <TextField id={fid('display_name')} label={t('nutrition.fields.display_name')} placeholder={t('nutrition.placeholders.display_name')} required value={d.display_name} onChange={set('display_name')} error={errors.display_name} maxLength={80} />
                <SelectMenuField id={fid('category')} label={t('nutrition.fields.category')} required options={categoryOptions} value={d.category} onChange={(value) => dispatch({ type: 'set', field: 'category', value })} error={errors.category} />
                <TextField id={fid('state')} full label={t('nutrition.fields.state')} placeholder={t('nutrition.placeholders.state')} help={t('nutrition.fields.state_helper')} value={d.state} onChange={set('state')} maxLength={60} />
              </div>
            </Card>

            <Card className="food-card" icon="bar_chart" title={t('nutrition.sections.nutrition')} titleId="food-macros-t">
              <div className="form-grid-4">
                {MACRO_FIELDS.map((k) => (
                  <TextField key={k} id={fid(k)} label={tk(`nutrition.macro_labels.${k}`)} placeholder={tk(`nutrition.placeholders.${k}`)} required type="number" inputMode="decimal" min={0} max={MACRO_MAX[k]} step="0.1"
                    value={d[k]} onChange={set(k)} error={errors[k]} describedBy={k === 'kcal' && warn ? WARN_ID : undefined} />
                ))}
              </div>
              {errors.macros && <FieldError id={`${fid('macros')}-e`}>{errors.macros}</FieldError>}
              {/* a warning, never a block: Save still works */}
              {warn && <p className="warn-banner" id={WARN_ID}><Icon name="warning" size="sm" /><span>{msgText(warn)}</span></p>}
            </Card>

            <section className="card food-card" id={fid('portions')} tabIndex={-1} aria-labelledby="food-servings-t">
              <CardHead icon="bowl" title={t('nutrition.sections.servings')} titleId="food-servings-t" />
              <div className="portions">
                {d.portions.map((p, i) => (
                  <div className="portion-row" key={p.key}>
                    <TextField id={fid(`portions[${i}].label`)} label={t('nutrition.fields.portion_label')} placeholder={t('nutrition.placeholders.portion_label')} required value={p.label} maxLength={80}
                      error={errors[`portions[${i}].label`]} onChange={(e) => dispatch({ type: 'portion', index: i, field: 'label', value: e.target.value })} />
                    <TextField id={fid(`portions[${i}].grams`)} label={t('nutrition.fields.portion_grams')} placeholder={t('nutrition.placeholders.portion_grams')} required type="number" inputMode="decimal" min={1} max={1000}
                      value={p.grams} error={errors[`portions[${i}].grams`]} onChange={(e) => dispatch({ type: 'portion', index: i, field: 'grams', value: e.target.value })} />
                    {/* the last serving stays (a food needs one) */}
                    {d.portions.length > 1 && (
                      <IconButton icon="delete" className="portion-rm" label={t('nutrition.fields.remove_portion', { name: p.label || String(i + 1) })}
                        onClick={() => { dispatch({ type: 'remove_portion', index: i }); focusNext.current = fid('portions'); }} />
                    )}
                  </div>
                ))}
              </div>
              <div className="sec-sm">
                <Button size="sm" icon="add" onClick={() => { dispatch({ type: 'add_portion' }); focusNext.current = fid(`portions[${d.portions.length}].label`); }}>{t('nutrition.fields.add_portion')}</Button>
              </div>
            </section>

            <div className="food-pair">
              <Card className="food-card food-solo" icon="sell" title={t('nutrition.sections.diet')} titleId="food-diet-t">
                <CheckboxGroup id={fid('diet_tags')} legend={t('nutrition.fields.diet_tags')} required options={dietOptions} value={d.diet_tags} error={errors.diet_tags}
                  onChange={(v) => dispatch({ type: 'diet', value: dietOptions.map((o) => o.value).filter((x) => v.includes(x)) as Food['diet_tags'] })} />
              </Card>
              <Card className="food-card food-solo" icon="link" title={t('nutrition.sections.source')} titleId="food-source-t">
                <TextField id={fid('source')} label={t('nutrition.fields.source')} placeholder={t('nutrition.placeholders.source')} required help={t('nutrition.fields.source_helper')} value={d.source} onChange={set('source')} error={errors.source} maxLength={600} />
              </Card>
            </div>
          </div>
          <FoodPreview draft={d} />
        </div>
        <SaveBar inline status={save.statusSlot} dirty={state.dirty}>
          <Button variant="quiet" onClick={() => leave('/nutrition')}>{t('common.cancel')}</Button>
          <Button type="submit" variant="primary" icon="save" {...save.buttonProps}>{isNew ? t('common.save') : t('common.save_changes')}</Button>
        </SaveBar>
      </form>
    </>
  );
}
