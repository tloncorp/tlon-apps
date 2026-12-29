import { expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('note preview keeps reference links, list continuations and literal HTML', async ({
  zodSetup,
}) => {
  const { page } = zodSetup;
  await helpers.createGroup(page);
  await helpers.openGroupSettings(page);
  await page.getByTestId('GroupChannels').getByText('Channels').click();
  await helpers.createChannel(page, 'Meeting notes', 'notes');
  await helpers.navigateToChannel(page, 'Meeting notes');

  await page.getByTestId('NotesRootNewHeaderAction').click();
  await page.getByText('New note', { exact: true }).last().click();
  await page
    .getByTestId('NotesBodyInput')
    .fill(
      [
        'See [the brief][b] before Friday.',
        '- Read\n  - Chapter one\n\n  Bring a copy.',
        '<div>Guests welcome.</div>',
        '<!-- private draft -->',
        '[b]: https://example.com/brief',
      ].join('\n\n')
    );
  await page.getByTestId('NotesPreviewToggle').click();
  const preview = page.getByTestId('NotesPreviewContent');
  await expect(preview).toContainText('See the brief before Friday.');
  await expect(preview).toContainText(/Chapter one[\s\S]*Bring a copy/);
  await expect(preview).toContainText('<div>Guests welcome.</div>');
  await expect(preview).not.toContainText('private draft');
});
