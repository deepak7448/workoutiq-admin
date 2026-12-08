import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { t } from '@/shared/copy';
import { configLabel, pickOption, roleLabel } from '@/shared/lib/people';
import { FeedList } from '@/shared/ui/FeedList';
import { KeyValueTable } from '@/shared/ui/KeyValueTable';
import { SettingRow } from '@/shared/ui/SettingRow';

describe('people shared components', () => {
  it('KeyValueTable: each label is a row header for its value', () => {
    render(<KeyValueTable label="Facts" rows={[{ id: 'a', label: 'Email', value: 'x@example.com' }, { id: 'b', label: 'Plan', value: <b>Free</b> }]} />);
    const table = screen.getByRole('table', { name: 'Facts' });
    expect(screen.getAllByRole('rowheader').map((h) => h.textContent)).toEqual(['Email', 'Plan']);
    expect(table).toHaveTextContent('x@example.com');
  });
  it('FeedList: one item per line with its time', () => {
    render(<FeedList label="Recent" items={[{ id: '1', text: 'A did B', meta: '6 Dec 2026, 10:00' }, { id: '2', text: 'C did D' }]} />);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('6 Dec 2026, 10:00');
    expect(screen.getByRole('list', { name: 'Recent' })).toBeInTheDocument();
  });
  it('SettingRow: gives its control the label and help ids', () => {
    render(<SettingRow id="s" label="AI coach" help="Helper">{({ labelId, helpId }) => <button type="button" aria-labelledby={labelId} aria-describedby={helpId}>x</button>}</SettingRow>);
    const b = screen.getByRole('button', { name: 'AI coach' });
    expect(b).toHaveAccessibleDescription('Helper');
  });
  it('labels and option narrowing', () => {
    expect(roleLabel('content_editor')).toBe(t('top_bar.role_content_editor'));
    expect(roleLabel('user')).toBe(t('users.role_user'));
    expect(configLabel('min_app_version')).toBe(t('config.min_version_title'));
    expect(configLabel('other')).toBe('other');
    expect(pickOption(['a', 'b'] as const, 'b')).toBe('b');
    expect(pickOption(['a', 'b'] as const, '<script>')).toBe('');
  });
});
