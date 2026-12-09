import { expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('workspace Activity lists another member’s message and opens its channel', async ({
  zodSetup,
  tenSetup,
}) => {
  test.setTimeout(180_000);
  const zodPage = zodSetup.page;
  const tenPage = tenSetup.page;
  const message = 'Ten posts for the activity check';

  await helpers.createGroup(zodPage);
  await helpers.inviteMembersToGroup(zodPage, ['ten']);
  await helpers.acceptGroupInvite(tenPage, '~ten, ~zod');

  // ~ten lands on the workspace's main chat and posts there.
  await helpers.sendMessage(tenPage, message);

  // The workspace sidebar opens Activity, which lists ~ten's message.
  await zodPage.getByTestId('GroupChannelsActivity').click();
  const row = zodPage
    .getByTestId('WorkspaceActivityRow')
    .filter({ hasText: message });
  await expect(row).toBeVisible({ timeout: 20000 });

  // A row opens its channel, here the main chat, with the message in it.
  await row.click();
  await expect(zodPage.getByTestId('WorkspaceActivityRow')).not.toBeVisible();
  await expect(
    zodPage.getByTestId('Post').getByText(message, { exact: true }).first()
  ).toBeVisible({ timeout: 10000 });

  // Back from Activity returns to the main chat.
  await zodPage.getByTestId('GroupChannelsActivity').click();
  await expect(row).toBeVisible();
  await helpers.navigateBack(zodPage);
  await expect(zodPage.getByTestId('WorkspaceActivityRow')).not.toBeVisible();
  await expect(zodPage.getByTestId('MessageInput')).toBeVisible();
});
