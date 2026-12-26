/* SelectMenu (select-only combobox): the styled dropdown that replaces the browser's native select popup. */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from '@/shared/ui/Dialog';
import { SelectMenu, SelectMenuField } from '@/shared/ui/SelectMenu';

const LEVELS = [{ value: 'beginner', label: 'Beginner' }, { value: 'intermediate', label: 'Intermediate' }, { value: 'advanced', label: 'Advanced' }];

function Level({ initial = '', required = true }: { initial?: string; required?: boolean }) {
  const [v, setV] = useState(initial);
  return (
    <>
      <SelectMenuField label="Level" required={required} options={LEVELS} value={v} onChange={setV} error={v ? undefined : 'Choose a level.'} />
      <button type="button">Outside</button>
    </>
  );
}
const combo = () => screen.getByRole('combobox', { name: /^Level/ });
const options = () => screen.getAllByRole('option').map((o) => o.textContent);

describe('SelectMenu', () => {
  it('is a labelled combobox with the field aria; the chosen option is marked and the empty choice is not offered when required', async () => {
    const user = userEvent.setup();
    render(<Level initial="intermediate" />);
    expect(combo()).toHaveTextContent('Intermediate');
    expect(combo()).toHaveAttribute('aria-required', 'true');
    expect(combo()).toHaveAttribute('aria-expanded', 'false');
    await user.click(combo());
    expect(screen.getByRole('listbox', { name: 'Level' })).toBeInTheDocument();
    expect(options()).toEqual(['Beginner', 'Intermediate', 'Advanced']);
    expect(screen.getByRole('option', { name: 'Intermediate' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('option', { name: 'Beginner' })).toHaveAttribute('aria-selected', 'false');
    await user.click(screen.getByRole('option', { name: 'Advanced' }));
    expect(combo()).toHaveTextContent('Advanced');
    expect(combo()).toHaveFocus();
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('required without a value: shows the placeholder (not pickable) and the error wiring', async () => {
    const user = userEvent.setup();
    render(<Level />);
    expect(combo()).toHaveTextContent('Choose…');
    expect(combo()).toHaveAttribute('aria-invalid', 'true');
    expect(combo()).toHaveAccessibleDescription('Choose a level.');
    await user.click(combo());
    expect(options()).toEqual(['Beginner', 'Intermediate', 'Advanced']);
  });

  it('optional: the empty choice is offered first', async () => {
    const user = userEvent.setup();
    render(<SelectMenu aria-label="Monday" placeholder="Rest" options={[{ value: 'a', label: 'Day A' }]} value="a" onChange={() => {}} />);
    await user.click(screen.getByRole('combobox', { name: 'Monday' }));
    expect(options()).toEqual(['Rest', 'Day A']);
  });

  it('keyboard: ↓ opens on the chosen option, ↓ ↑ Home End move (activedescendant), Enter picks, Escape closes without picking', async () => {
    const user = userEvent.setup();
    render(<Level initial="beginner" />);
    combo().focus();
    await user.keyboard('{ArrowDown}');
    const active = () => document.getElementById(combo().getAttribute('aria-activedescendant') ?? '')?.textContent;
    expect(active()).toBe('Beginner');
    await user.keyboard('{ArrowDown}');
    expect(active()).toBe('Intermediate');
    await user.keyboard('{End}');
    expect(active()).toBe('Advanced');
    await user.keyboard('{ArrowDown}'); // stays on the last
    expect(active()).toBe('Advanced');
    await user.keyboard('{Home}');
    expect(active()).toBe('Beginner');
    await user.keyboard('{ArrowDown}{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(combo()).toHaveTextContent('Beginner');
    expect(combo()).toHaveFocus();
    await user.keyboard('{Enter}{ArrowDown}{Enter}');
    expect(combo()).toHaveTextContent('Intermediate');
    await user.keyboard(' ');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('typeahead: letters jump to the next match (open or closed)', async () => {
    const user = userEvent.setup();
    render(<Level initial="beginner" />);
    combo().focus();
    await user.keyboard('a');
    const active = () => document.getElementById(combo().getAttribute('aria-activedescendant') ?? '')?.textContent;
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(active()).toBe('Advanced');
    await user.keyboard('{Enter}');
    expect(combo()).toHaveTextContent('Advanced');
  });

  it('a click outside closes it without picking', async () => {
    const user = userEvent.setup();
    render(<Level initial="beginner" />);
    await user.click(combo());
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Outside' }));
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(combo()).toHaveTextContent('Beginner');
  });

  it('placeholder={null}: no empty choice and no "required" mark (rows per page)', async () => {
    const user = userEvent.setup();
    render(<SelectMenuField label="Rows" placeholder={null} options={[{ value: '25', label: '25' }, { value: '50', label: '50' }]} value="25" onChange={() => {}} />);
    const box = screen.getByRole('combobox', { name: 'Rows' });
    expect(box).not.toHaveAttribute('aria-required');
    await user.click(box);
    expect(options()).toEqual(['25', '50']);
  });

  it('filter variant: the label shows inside the button before the value; "All" is a real choice', async () => {
    const user = userEvent.setup();
    function Status() {
      const [v, setV] = useState('draft');
      return <SelectMenuField filter label="Status" placeholder="All" options={[{ value: 'draft', label: 'Draft' }]} value={v} onChange={setV} />;
    }
    render(<Status />);
    const box = screen.getByRole('combobox', { name: 'Status' });
    expect(box.querySelector('.selm-lbl')).toHaveTextContent('Status');
    expect(box.querySelector('.selm-lbl')).toHaveAttribute('aria-hidden', 'true');
    expect(box).toHaveTextContent('StatusDraft');
    await user.click(box);
    expect(options()).toEqual(['All', 'Draft']);
    await user.click(screen.getByRole('option', { name: 'All' }));
    expect(box).toHaveTextContent('StatusAll');
  });

  it('inside a dialog Escape closes only the list; a second Escape closes the dialog', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Dialog open title="Schedule" onClose={onClose}><Level initial="beginner" /></Dialog>);
    expect(combo()).toHaveFocus(); // the dialog focuses its first field, the combobox
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });

  describe('placement', () => {
    afterEach(() => { vi.restoreAllMocks(); });
    it('opens upward when there is no room below the trigger (the pager at the page foot)', async () => {
      const user = userEvent.setup();
      const top = window.innerHeight - 40;
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top, bottom: top + 36, left: 10, right: 74, width: 64, height: 36 } as DOMRect);
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(100);
      render(<Level initial="beginner" />);
      await user.click(combo());
      expect(screen.getByRole('listbox').style.top).toBe(`${top - 6 - 100}px`);
    });
  });
});
