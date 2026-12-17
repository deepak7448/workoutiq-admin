/* App config: the test purchase accounts card (user ids whose store test purchases give Premium on the live server). */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { t } from '@/shared/copy';
import { ConfigScreen } from '@/features/config/components/ConfigScreen';
import { checkSetting, confirmCopy, fieldErrorTexts, textValues } from '@/features/config/lib/config';
import { getApi } from '@/shared/lib/api';
import { devSignInAs } from '@/shared/lib/api/mock/server';
import { validateSandboxAccounts } from '@/shared/lib/domain/config';
import { MATRIX } from '@/shared/lib/rbac';
import { db, expectToast, renderScreen, toasts } from './helpers/people';

const ID_A = '7f6c8a5e-2a0e-4d55-9f1e-2c9f8b1d3e4a';
const ID_B = '00000000-0000-0000-0000-000000000001';
const PATH = 'sandbox_purchase_accounts';
const idsUpTo = (n: number) => Array.from({ length: n }, (_, i) => `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`);

async function adminConfig() {
  devSignInAs('admin');
  return getApi().config.get();
}

describe('test purchase accounts rules (pure)', () => {
  it('like the server: a bad id is invalid on its item; then too many (with {max}) or repeats on the list', async () => {
    const { values, sandbox_purchase_accounts_max: max } = await adminConfig();
    expect(values.sandbox_purchase_accounts).toEqual([]);
    expect(max).toBe(db().config.sandbox_purchase_accounts_max);
    expect(validateSandboxAccounts([], max)).toEqual({});
    expect(validateSandboxAccounts(idsUpTo(max), max)).toEqual({});
    expect(validateSandboxAccounts([ID_A, ID_A.toUpperCase(), 'someone@example.com', 7], max)).toEqual({
      [`${PATH}[1]`]: { key: 'errors.field_invalid' },
      [`${PATH}[2]`]: { key: 'errors.field_invalid' },
      [`${PATH}[3]`]: { key: 'errors.field_invalid' },
    });
    expect(validateSandboxAccounts(idsUpTo(max + 1), max)).toEqual({ [PATH]: { key: 'errors.field_invalid', params: { max } } });
    expect(validateSandboxAccounts([ID_A, ID_A], max)).toEqual({ [PATH]: { key: 'errors.field_invalid' } });
    expect(validateSandboxAccounts(ID_A, max)).toEqual({ [PATH]: { key: 'errors.field_invalid' } });
  });
  it('the form trims, lowercases and drops blank lines; server keys become this card\'s words', async () => {
    const c = await adminConfig();
    expect(textValues(c)[PATH]).toBe('');
    const typed = `  ${ID_A.toUpperCase()} \n\n${ID_B}\n`;
    expect(checkSetting(PATH, () => typed, c)).toEqual({ change: { key: PATH, value: [ID_A, ID_B] }, errors: {} });
    expect(checkSetting(PATH, () => `${ID_A}\n${ID_A.toUpperCase()}`, c).errors).toEqual({ [PATH]: { key: 'errors.field_invalid' } });
    const max = c.sandbox_purchase_accounts_max;
    expect(fieldErrorTexts(PATH, { [PATH]: { key: 'errors.field_invalid', params: { max } } }, c)).toEqual({ [PATH]: t('config.sandbox_too_many', { max }) });
    expect(fieldErrorTexts(PATH, { [PATH]: { key: 'errors.field_invalid' } }, c)).toEqual({ [PATH]: t('config.sandbox_repeated') });
    expect(fieldErrorTexts(PATH, { [`${PATH}[2]`]: { key: 'errors.field_invalid' } }, c)).toEqual({ [PATH]: t('config.sandbox_bad_id', { n: 3 }) });
    expect(confirmCopy({ key: PATH, value: [ID_A] }, c)).toMatchObject({ title: t('config.confirm_title', { setting: t('config.sandbox_title') }), body: t('config.confirm_sandbox_body') });
  });
  it('the demo API checks the list the same way', async () => {
    const { sandbox_purchase_accounts_max: max } = await adminConfig();
    await expect(getApi().config.set(PATH, ['nope'])).rejects.toMatchObject({ kind: 'validation', fields: { [`${PATH}[0]`]: { key: 'errors.field_invalid' } } });
    await expect(getApi().config.set(PATH, idsUpTo(max + 1))).rejects.toMatchObject({ fields: { [PATH]: { key: 'errors.field_invalid', params: { max } } } });
    await expect(getApi().config.set(PATH, null as never)).rejects.toMatchObject({ fields: { [PATH]: { key: 'errors.field_invalid' } } });
    expect((await getApi().config.set(PATH, [ID_A])).values.sandbox_purchase_accounts).toEqual([ID_A]);
  });
});

describe('test purchase accounts card', () => {
  it('help and limit described; a bad id is refused with focus; good ids are saved lowercased and audited', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    const max = db().config.sandbox_purchase_accounts_max;
    const box = await screen.findByLabelText(t('config.sandbox_label'));
    expect(box).toHaveAccessibleDescription(`${t('config.sandbox_help')} ${t('config.sandbox_helper', { max })}`);
    expect(screen.getByText(t('config.sandbox_count', { n: 0, max }))).toBeInTheDocument();

    await user.type(box, `${ID_A}\nnot-an-id`);
    await user.click(screen.getByRole('button', { name: t('config.save_sandbox') }));
    await waitFor(() => expect(box).toHaveFocus());
    expect(box).toHaveAccessibleDescription(expect.stringContaining(t('config.sandbox_bad_id', { n: 2 })));
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.clear(box);
    await user.type(box, `${ID_A.toUpperCase()}\n${ID_B}`);
    expect(screen.getByText(t('config.sandbox_count', { n: 2, max }))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t('config.save_sandbox') }));
    const dlg = screen.getByRole('dialog', { name: t('config.confirm_title', { setting: t('config.sandbox_title') }) });
    expect(dlg).toHaveTextContent(t('config.confirm_sandbox_body'));
    await user.click(within(dlg).getByRole('button', { name: t('config.confirm') }));
    await expectToast(t('config.toast_saved'));
    expect(db().config.sandbox_purchase_accounts).toEqual([ID_A, ID_B]);
    expect(db().audit.at(-1)).toMatchObject({ action: 'config.set', target: { type: 'configuration', id: PATH } });
  });
  it('a 422 from the server (repeated) lands on the box, not in a toast', async () => {
    const user = userEvent.setup();
    devSignInAs('admin');
    renderScreen(<ConfigScreen />);
    const box = await screen.findByLabelText(t('config.sandbox_label'));
    await user.type(box, ID_A);
    await user.click(screen.getByRole('button', { name: t('config.save_sandbox') }));
    // the server sees a repeat the form didn't send, as if the list had changed underneath
    const api = await import('@/shared/lib/api/mock/api-people');
    const set = api.peopleApi.config.set;
    api.peopleApi.config.set = ((key: never, value: string[], o?: never) => set(key, [...value, ...value] as never, o)) as never;
    try {
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: t('config.confirm') }));
      await waitFor(() => expect(box).toHaveAccessibleDescription(expect.stringContaining(t('config.sandbox_repeated'))));
      await waitFor(() => expect(box).toHaveFocus());
      expect(toasts()).not.toContain(t('config.save_error_invalid'));
    } finally {
      api.peopleApi.config.set = set;
    }
  });
  it('read only: the ids, or a plain "no accounts" line; no Save button', async () => {
    devSignInAs('admin');
    const actions = MATRIX.admin.config;
    MATRIX.admin.config = ['view'];
    try {
      renderScreen(<ConfigScreen />);
      const value = async () => (await screen.findByText(t('config.sandbox_label'), { selector: 'dt' })).nextElementSibling;
      expect(await value()).toHaveTextContent(t('config.sandbox_none'));
      expect(screen.queryByRole('button', { name: t('config.save_sandbox') })).toBeNull();
    } finally {
      MATRIX.admin.config = actions;
    }
  });
});
