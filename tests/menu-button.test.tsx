/* MenuButton (ARIA menu button) and ViewToggle: the shared controls behind the row ⋯ menu, Import / Export and the
   Exercises grid / list switch. */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MenuButton } from '@/shared/ui/MenuButton';
import { ViewToggle } from '@/shared/ui/ViewToggle';

describe('MenuButton', () => {
  it('↓ opens on the first item; ↑ ↓ wrap, Home / End jump; Enter runs the item with focus back on the button', async () => {
    const user = userEvent.setup();
    const run = vi.fn();
    render(<MenuButton label="Actions" icon="more_horiz" iconOnly items={[
      { id: 'a', label: 'One', onSelect: vi.fn() }, { id: 'b', label: 'Two', onSelect: run }, { id: 'c', label: 'Three', danger: true, onSelect: vi.fn() },
    ]} />);
    const button = screen.getByRole('button', { name: 'Actions' });
    expect(button).toHaveAttribute('aria-haspopup', 'menu');
    button.focus();
    await user.keyboard('{ArrowDown}');
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('menuitem', { name: 'One' })).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('menuitem', { name: 'Three' })).toHaveFocus();
    await user.keyboard('{Home}{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Two' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(run).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
    expect(button).toHaveFocus();
  });
  it('Escape and a click outside close it; no items, no button', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<><MenuButton label="Import / Export" icon="import_export" items={[{ id: 'a', label: 'Export CSV', onSelect: vi.fn() }]} /><p>outside</p></>);
    await user.click(screen.getByRole('button', { name: 'Import / Export' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('button', { name: 'Import / Export' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Import / Export' }));
    await user.click(screen.getByText('outside'));
    expect(screen.queryByRole('menu')).toBeNull();
    rerender(<MenuButton label="Empty" icon="more_horiz" items={[]} />);
    expect(screen.queryByRole('button', { name: 'Empty' })).toBeNull();
  });
});

describe('ViewToggle', () => {
  it('one pressed button per view, in a named group', async () => {
    const user = userEvent.setup();
    function Host() {
      const [v, setV] = useState<'list' | 'grid'>('list');
      return <ViewToggle label="Layout" value={v} onChange={setV} options={[{ value: 'grid', label: 'Grid view', icon: 'grid_view' }, { value: 'list', label: 'List view', icon: 'view_list' }]} />;
    }
    render(<Host />);
    expect(screen.getByRole('group', { name: 'Layout' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'List view' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Grid view' }));
    expect(screen.getByRole('button', { name: 'Grid view' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'List view' })).toHaveAttribute('aria-pressed', 'false');
  });
});
