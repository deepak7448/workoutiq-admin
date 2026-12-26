/* DateField: the styled date picker that replaces <input type="date"> (user 2026-12-26). */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { t } from '@/shared/copy';
import { todayIst } from '@/shared/lib/format';
import { DateField } from '@/shared/ui/DateField';
import { Dialog } from '@/shared/ui/Dialog';
import { calendarOf, pickDate } from './helpers/date';

function Start({ initial = '', required = false, min, max, error }: { initial?: string; required?: boolean; min?: string; max?: string; error?: string }) {
  const [v, setV] = useState(initial);
  return (
    <>
      <DateField label="Start date" required={required} min={min} max={max} value={v} onChange={setV} error={error} />
      <output data-testid="value">{v}</output>
    </>
  );
}
const field = () => screen.getByRole('combobox', { name: /^Start date/ });
const value = () => screen.getByTestId('value').textContent;
const day = (iso: string) => calendarOf(field()).querySelector<HTMLButtonElement>(`[data-day="${iso}"]:not([data-outside]) button`)!;

describe('DateField', () => {
  it('shows the date in words (or the placeholder); opens a calendar on the chosen month and picks a day', async () => {
    const user = userEvent.setup();
    render(<Start initial="2026-12-01" />);
    expect(field()).toHaveTextContent('1 Dec 2026');
    expect(field()).toHaveAttribute('aria-haspopup', 'dialog');
    await user.click(field());
    const cal = calendarOf(field());
    expect(cal).toHaveAttribute('role', 'dialog');
    expect(cal.querySelector('[data-day="2026-12-01"]')).toHaveAttribute('aria-selected', 'true');
    await user.click(day('2026-12-14'));
    expect(value()).toBe('2026-12-14');
    expect(field()).toHaveTextContent('14 Dec 2026');
    expect(field()).toHaveFocus();
    expect(field()).toHaveAttribute('aria-expanded', 'false');
  });

  it('empty: the placeholder; picking across months', async () => {
    const user = userEvent.setup();
    render(<Start initial="2026-12-01" />);
    await pickDate(user, field(), '2027-02-03');
    expect(value()).toBe('2027-02-03');
  });

  it('keyboard: focus starts on the chosen day; arrows move, PageDown goes a month on, Enter picks', async () => {
    const user = userEvent.setup();
    render(<Start initial="2026-12-01" />);
    field().focus();
    await user.keyboard('{ArrowDown}');
    expect(day('2026-12-01')).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(day('2026-12-02')).toHaveFocus();
    await user.keyboard('{PageDown}');
    expect(day('2027-01-02')).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(value()).toBe('2027-01-02');
    expect(field()).toHaveFocus();
  });

  it('min/max: days outside are disabled and can\'t be picked; Today is refused when out of range', async () => {
    const user = userEvent.setup();
    render(<Start initial="2030-06-15" min="2030-06-10" max="2030-06-20" />);
    await user.click(field());
    expect(day('2030-06-09')).toBeDisabled();
    expect(day('2030-06-21')).toBeDisabled();
    await user.click(day('2030-06-09'));
    expect(value()).toBe('2030-06-15');
    expect(within(calendarOf(field())).getByRole('button', { name: t('common.date_today') })).toBeDisabled();
    expect(within(calendarOf(field())).getByRole('button', { name: t('common.date_prev_month') })).toHaveAttribute('aria-disabled', 'true');
  });

  it('Today picks today; Clear empties an optional field and is not offered on a required one', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Start initial="2026-12-01" />);
    await user.click(field());
    await user.click(within(calendarOf(field())).getByRole('button', { name: t('common.date_clear') }));
    expect(value()).toBe('');
    expect(field()).toHaveTextContent(t('common.date_placeholder'));
    await user.click(field());
    await user.click(within(calendarOf(field())).getByRole('button', { name: t('common.date_today') }));
    expect(value()).toBe(todayIst());
    unmount();
    render(<Start initial="2026-12-01" required />);
    await user.click(field());
    expect(within(calendarOf(field())).queryByRole('button', { name: t('common.date_clear') })).toBeNull();
  });

  it('required + error: aria-required, aria-invalid and the error read as its description', () => {
    render(<Start required error="Choose a start date." />);
    expect(field()).toHaveAttribute('aria-required', 'true');
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(field()).toHaveAccessibleDescription('Choose a start date.');
    expect(field()).toHaveTextContent(t('common.date_placeholder'));
  });

  it('inside a dialog Escape closes only the calendar and returns focus to the field', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Dialog open title="Schedule" onClose={onClose}><Start initial="2026-12-01" /></Dialog>);
    await user.click(field());
    expect(day('2026-12-01')).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(field()).toHaveAttribute('aria-expanded', 'false');
    expect(field()).toHaveFocus();
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });
});
