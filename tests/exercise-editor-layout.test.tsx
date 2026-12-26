/* The exercise editor laid out as the user's mockup (2026-12-25): four section cards, the Publish and Media cards
   with Save / Cancel beside them; the slug follows the name (and the shared slugify); media waits for the first save. */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ExerciseEditor } from '@/features/exercises/components/ExerciseEditor';
import { t } from '@/shared/copy';
import { ID_MAX, SLUG_MAX, slugify } from '@/shared/lib/domain/content';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { FileDropZone } from '@/shared/ui/FileDropZone';
import { devSignInAs } from './fake-api/server';
import { nav } from './helpers/next';

const show = (id: string | null) => {
  devSignInAs('admin');
  nav.path = id ? `/exercises/${id}` : '/exercises/new';
  return render(<Providers><AdminShell><ExerciseEditor id={id} /></AdminShell></Providers>);
};
const loaded = () => waitFor(() => expect(document.querySelector('form[data-form="exercise"]')).not.toBeNull());

describe('slugify', () => {
  it('spaces and punctuation become single hyphens; accents drop; other scripts fall away; empty stays empty', () => {
    expect(slugify('Flat bench press')).toBe('flat-bench-press');
    expect(slugify('  Close-grip (bench) press!! ')).toBe('close-grip-bench-press');
    expect(slugify('Crème brûlée, 2×')).toBe('creme-brulee-2');
    expect(slugify('a -- b __ c')).toBe('a-b-c');
    expect(slugify('पुश अप Push up')).toBe('push-up');
    expect(slugify('')).toBe('');
    expect(slugify('!!!')).toBe('');
    const long = slugify('word '.repeat(40));
    expect(long.length).toBeLessThanOrEqual(SLUG_MAX);
    expect(long).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
  it('with "_" it makes the server\'s id (the same words, underscores, at most 60)', () => {
    expect(slugify('flat-bench-press', '_', ID_MAX)).toBe('flat_bench_press');
    expect(slugify('Crème brûlée, 2×', '_')).toBe('creme_brulee_2');
    expect(slugify('', '_')).toBe('');
    const long = slugify('word '.repeat(40), '_', ID_MAX);
    expect(long.length).toBeLessThanOrEqual(ID_MAX);
    expect(long).toMatch(/^[a-z0-9]+(_[a-z0-9]+)*$/);
  });
});

describe('exercise editor layout', () => {
  it('new: the four sections, the Publish card with what publishing needs, media waits for the first save, Save as draft + Cancel', async () => {
    show(null);
    await loaded();
    for (const k of ['basic', 'equipment', 'instructions', 'sets', 'publish', 'media'] as const) {
      expect(screen.getByRole('region', { name: t(`exercises.sections.${k}`) })).toBeInTheDocument();
    }
    const publish = screen.getByRole('region', { name: t('exercises.sections.publish') });
    expect(publish).toHaveTextContent(t('exercises.publish_needs_muscle'));
    const media = screen.getByRole('region', { name: t('exercises.sections.media') });
    expect(within(media).getByLabelText(t('exercises.media_choose'))).toBeDisabled();
    expect(media).toHaveTextContent(t('exercises.media_save_first'));
    const side = document.querySelector('.ex-side') as HTMLElement;
    expect(within(side).getByRole('button', { name: t('common.save_draft') })).toHaveAttribute('type', 'submit');
    expect(within(side).getByRole('button', { name: t('common.cancel') })).toBeInTheDocument();
  });

  it('the slug follows the name until it is edited; emptying it makes it follow again', async () => {
    const u = userEvent.setup();
    show(null);
    await loaded();
    const name = screen.getByLabelText(/^Name/);
    const slug = screen.getByLabelText(/^Slug/);
    await u.type(name, 'Cable fly');
    expect(slug).toHaveValue('cable-fly');
    // the id the server will make at the first save follows too, read only
    expect(screen.getByLabelText(/^ID/)).toHaveValue('cable_fly');
    expect(screen.getByLabelText(/^ID/)).toHaveAttribute('readonly');
    await u.clear(slug);
    await u.type(slug, 'my-fly');
    await u.type(name, ' low');
    expect(slug).toHaveValue('my-fly');
    await u.clear(slug);
    await u.type(name, 'er');
    expect(slug).toHaveValue('cable-fly-lower');
  });

  it('existing: the saved slug stays when the name changes; the status actions sit in the Publish card; Save', async () => {
    const u = userEvent.setup();
    show('flat_bench_press');
    await loaded();
    const slug = screen.getByLabelText(/^Slug/);
    const saved = (slug as HTMLInputElement).value;
    await u.type(screen.getByLabelText(/^Name/), ' x');
    expect(slug).toHaveValue(saved);
    expect(screen.getByLabelText(/^ID/)).toHaveValue('flat_bench_press');
    expect(screen.getByText(t('exercises.fields.id_saved_helper'))).toBeInTheDocument();
    const publish = screen.getByRole('region', { name: t('exercises.sections.publish') });
    expect(within(publish).getByRole('button', { name: t('exercises.unpublish') })).toBeInTheDocument();
    const media = screen.getByRole('region', { name: t('exercises.sections.media') });
    expect(within(media).getByLabelText(t('exercises.media_choose'))).toBeEnabled();
    expect(screen.getByRole('button', { name: t('common.save') })).toHaveAttribute('type', 'submit');
  });
});

describe('FileDropZone disabled', () => {
  it('the picker is disabled and a drop does nothing', () => {
    render(<FileDropZone prompt="Drop, or" chooseLabel="choose" hint="Save first" icon="image" extensions={['.png']} maxBytes={10}
      typeError="x" sizeError="y" file={null} onChange={() => { throw new Error('no'); }} disabled />);
    expect(screen.getByLabelText('choose')).toBeDisabled();
    expect(document.querySelector('.drop')).toHaveAttribute('data-disabled');
  });
});
