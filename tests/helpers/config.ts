import { screen, within } from '@testing-library/react';
import { t } from '@/shared/copy';

/** A config card's own "Save changes": every card has one, so the card (a region named by its title) says which. */
export const saveIn = (title: string) => within(screen.getByRole('region', { name: title })).getByRole('button', { name: t('common.save_changes') });
