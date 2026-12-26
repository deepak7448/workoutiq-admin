/* Muscles & groups redesign (user mockup 2026-12-25): summary tiles, group cards that filter the table, the table's
   columns, the Mapping overview tab, RBAC, and the fake backend's overview rules. */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { MusclesScreen } from '@/features/muscles/components/MusclesScreen';
import { loadOverview } from '@/features/muscles/lib/overview';
import { t, tn } from '@/shared/copy';
import { MuscleGroupTile } from '@/shared/ui/MuscleGroupIcon';
import { AdminShell } from '@/shared/layout/AdminShell';
import { Providers } from '@/shared/layout/Providers';
import { getApi, type AdminApi } from '@/shared/lib/api';
import type { StaffRole } from '@/shared/types/data';
import { devSignInAs } from './fake-api/server';
import { MUSCLE_GROUPS, MUSCLES } from './fake-api/data';
import { nav } from './helpers/next';
import { rangeText } from './helpers/pages';

const show = (role: StaffRole = 'admin') => {
  devSignInAs(role);
  nav.path = '/muscles';
  return render(<Providers><AdminShell><MusclesScreen /></AdminShell></Providers>);
};
const tab = (name: string) => screen.getByRole('tab', { name });
const groupCards = () => screen.findByRole('region', { name: t('muscles.groups_title') });

describe('the overview (from the groups list and the per-muscle exercise counts)', () => {
  it('muscles, unmapped, coverage and groups', async () => {
    devSignInAs('support');
    const o = await loadOverview(getApi(), new AbortController().signal);
    expect(o).toMatchObject({ muscles: MUSCLES.length, unmapped: 0, coverage_pct: 100 });
    expect(o.groups).toHaveLength(MUSCLE_GROUPS.length);
    expect(o.groups.reduce((n, g) => n + g.muscles, 0)).toBe(MUSCLES.length);
  });
  it('coverage rounds down and counts muscles with no exercises', async () => {
    devSignInAs('support');
    // getApi() is a lazy proxy (its methods can't be spread), so only the two calls the overview makes are given
    const fakeApi = { muscles: { groups: () => getApi().muscles.groups(), summary: async () => ({ a: { exercises: 2 }, b: { exercises: 0 }, c: { exercises: 1 } }) } } as unknown as AdminApi;
    expect(await loadOverview(fakeApi, new AbortController().signal)).toMatchObject({ muscles: 3, unmapped: 1, coverage_pct: 66 });
  });
});

describe('muscles page: header and tiles', () => {
  it('lead line, four tiles from the overview (coverage in %), two tabs with icons (no Mapping overview); no Import / Export', async () => {
    show();
    expect(await screen.findByText(t('muscles.kpi_coverage'))).toBeInTheDocument();
    expect(screen.getByText(t('muscles.lead'))).toBeInTheDocument();
    const tiles = document.querySelector('.list-tiles') as HTMLElement;
    expect(within(tiles).getByText(t('muscles.kpi_muscles')).closest('.tile')).toHaveTextContent(String(MUSCLES.length));
    expect(within(tiles).getByText(t('muscles.kpi_groups')).closest('.tile')).toHaveTextContent(String(MUSCLE_GROUPS.length));
    expect(within(tiles).getByText(t('muscles.kpi_coverage')).closest('.tile')).toHaveTextContent('100%');
    for (const name of [t('muscles.tab_muscles'), t('muscles.groups_title')]) expect(tab(name).querySelector('svg')).not.toBeNull();
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /import|export/i })).toBeNull();
  });
});

describe('muscle-group icons', () => {
  const tile = (id: string) => render(<MuscleGroupTile id={id} />).container.firstElementChild as HTMLElement;
  const toneOf = (el: HTMLElement) => [...el.classList].find((c) => c.startsWith('tone-'));
  it('every built-in group has its own icon and a fixed tone; neighbours in list order differ', () => {
    const groups = [...MUSCLE_GROUPS].sort((a, b) => a.order - b.order);
    const tones = groups.map((g) => {
      const el = tile(g.id);
      expect(el.querySelector(`svg[data-group="${g.id}"][aria-hidden="true"] path`)).not.toBeNull();
      expect(toneOf(el)).not.toBe('tone-neutral');
      return toneOf(el);
    });
    tones.slice(1).forEach((tone, i) => expect(tone).not.toBe(tones[i]));
  });
  it('a custom or unknown group gets the generic icon in neutral', () => {
    const el = tile('my_custom_group');
    expect(el.querySelector('svg[data-group]')).toBeNull();
    expect(el.querySelector('svg')).not.toBeNull();
    expect(toneOf(el)).toBe('tone-neutral');
  });
});

describe('muscles tab: group cards and the table', () => {
  it('a group card filters the table (pressed); clicking it again shows all', async () => {
    const user = userEvent.setup();
    show();
    await screen.findByText(rangeText(MUSCLES.length));
    const chest = MUSCLE_GROUPS.find((g) => g.id === 'chest');
    const n = MUSCLES.filter((m) => m.group === 'chest').length;
    const card = within(await groupCards()).getByRole('button', { name: new RegExp(`^${chest?.display_name}`) });
    expect(card).toHaveTextContent(tn('muscles.group_card_count', n));
    expect(card.querySelector('.ico-tile.tone-red svg[data-group="chest"]')).not.toBeNull();
    await user.click(card);
    expect(card).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByText(rangeText(n))).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: t('muscles.table_title', { n }) })).toBeInTheDocument();
    await user.click(card);
    expect(card).toHaveAttribute('aria-pressed', 'false');
    expect(await screen.findByText(rangeText(MUSCLES.length))).toBeInTheDocument();
  });
  it('Manage groups opens the Muscle groups tab', async () => {
    const user = userEvent.setup();
    show();
    await user.click(within(await groupCards()).getByRole('button', { name: t('muscles.manage_groups') }));
    expect(tab(t('muscles.groups_title'))).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('table', { name: t('muscles.groups_label') })).toBeInTheDocument();
  });
  it('columns: Description (not Location), group tag, Edit to the editor; no checkboxes or delete', async () => {
    show();
    await screen.findByText(rangeText(MUSCLES.length));
    const table = screen.getByRole('table', { name: t('muscles.title') });
    const headers = within(table).getAllByRole('columnheader').map((h) => h.textContent);
    expect(headers).toEqual([t('muscles.col_name'), t('muscles.col_group'), t('muscles.col_description'), t('muscles.col_exercises'), t('muscles.col_mesh_id'), t('common.col_actions')]);
    const row = screen.getByRole('link', { name: 'Deltoid (lateral)' }).closest('tr') as HTMLElement;
    expect(row.querySelector('.tag')).not.toBeNull();
    expect(within(row).getByRole('link', { name: t('muscles.edit_muscle_for', { name: 'Deltoid (lateral)' }) })).toHaveAttribute('href', '/muscles/deltoid_lateral');
    expect(within(table).queryByRole('checkbox')).toBeNull();
    expect(within(table).queryByRole('button', { name: /delete/i })).toBeNull();
  });
  it('support (view only): no Edit column, no Create group', async () => {
    show('support');
    await screen.findByText(rangeText(MUSCLES.length));
    const table = screen.getByRole('table', { name: t('muscles.title') });
    expect(within(table).queryByRole('columnheader', { name: t('common.col_actions') })).toBeNull();
    expect(screen.queryByRole('link', { name: t('muscles.edit_muscle_for', { name: 'Deltoid (lateral)' }) })).toBeNull();
    expect(screen.queryByRole('button', { name: t('muscles.add_group') })).toBeNull();
  });
});
