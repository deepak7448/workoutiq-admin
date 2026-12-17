/* Shared pieces added by the catalog group: ListField, useFormState, isSafeId, api.muscles.summary. */
import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { useFormState } from '@/shared/hooks/useFormState';
import { getApi, ApiError } from '@/shared/lib/api';
import { devSignInAs } from '@/shared/lib/api/mock/server';
import { EXERCISE_MUSCLES } from '@/shared/data';
import { isSafeId } from '@/shared/lib/ids';
import { ListField, ReadOnlyList } from '@/shared/ui/ListField';

function Harness({ error, itemErrors }: { error?: string; itemErrors?: Record<number, string> }) {
  const [v, setV] = useState(['First', '']);
  return <ListField id="f-steps" legend="Steps" value={v} onChange={setV} addLabel="Add step" removeLabel={(n) => `Remove step ${n}`} required error={error} itemErrors={itemErrors} />;
}

describe('ListField', () => {
  it('numbered items, add, edit, remove (focus moves to Add)', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.getByRole('group', { name: /Steps/ })).toBeInTheDocument();
    expect(screen.getByLabelText('Steps 1')).toHaveValue('First');
    await user.type(screen.getByLabelText('Steps 2'), 'Second');
    await user.click(screen.getByRole('button', { name: 'Add step' }));
    expect(screen.getByLabelText('Steps 3')).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Remove step 1' }));
    expect(screen.getByLabelText('Steps 1')).toHaveValue('Second');
    expect(screen.getByRole('button', { name: 'Add step' })).toHaveFocus();
  });
  it('group and item errors are wired to aria', () => {
    render(<Harness error="Add at least one step." itemErrors={{ 1: 'Step 2 is empty.' }} />);
    expect(screen.getByRole('group', { name: /Steps/ })).toHaveAttribute('aria-describedby', 'f-steps-e');
    expect(screen.getByLabelText('Steps 2')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Steps 2')).toHaveAccessibleDescription('Step 2 is empty.');
  });
  it('ReadOnlyList shows only filled items, no inputs', () => {
    const { container } = render(<ReadOnlyList label="Steps" value={['A', ' ', 'B']} />);
    expect(container.querySelectorAll('li')).toHaveLength(2);
    expect(container.querySelector('textarea')).toBeNull();
  });
});

describe('useFormState', () => {
  it('dirty tracking, field errors cleared on edit, clean form follows the source, dirty form keeps edits', () => {
    const { result, rerender } = renderHook(({ src, k }) => useFormState(src, k), { initialProps: { src: { a: '1', b: '2' }, k: 'v1' } });
    expect(result.current.dirty).toBe(false);
    act(() => result.current.setErrors({ a: 'bad', 'b.0': 'x' }));
    act(() => result.current.set('a', 'changed'));
    expect(result.current.dirty).toBe(true);
    expect(result.current.errors).toEqual({ 'b.0': 'x' });
    rerender({ src: { a: 'server', b: '2' }, k: 'v2' });
    expect(result.current.data.a).toBe('changed');
    act(() => result.current.commit({ a: 'changed', b: '2' }, 'v3'));
    expect(result.current.dirty).toBe(false);
    rerender({ src: { a: 'fresh', b: '3' }, k: 'v4' });
    expect(result.current.data).toEqual({ a: 'fresh', b: '3' });
  });
});

describe('isSafeId', () => {
  it('accepts seed-style ids only', () => {
    expect(isSafeId('flat_bench_press')).toBe(true);
    for (const bad of ['', '../x', 'A', 'x y', '%2e', 'a'.repeat(81), null, 3]) expect(isSafeId(bad)).toBe(false);
  });
});

describe('api.muscles.summary', () => {
  it('exercise counts from the mapping and live male mesh names; needs muscles view', async () => {
    devSignInAs('support');
    const s = await getApi().muscles.summary();
    expect(s.deltoid_lateral.exercises).toBe(EXERCISE_MUSCLES.filter((m) => m.muscle_id === 'deltoid_lateral').length);
    expect(s.deltoid_lateral.meshes).toContain('deltoid_lateral__l');
    devSignInAs(null);
    await expect(getApi().muscles.summary()).rejects.toBeInstanceOf(ApiError);
  });
});
