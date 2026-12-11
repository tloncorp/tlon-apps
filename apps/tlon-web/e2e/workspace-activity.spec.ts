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

test('a workspace Activity thread row opens the thread', async ({
  zodSetup,
  tenSetup,
}) => {
  test.setTimeout(180_000);
  const zodPage = zodSetup.page;
  const tenPage = tenSetup.page;
  const parent = 'Ten starts a thread for the activity check';
  const reply = 'Ten replies in the activity thread';

  await helpers.createGroup(zodPage);
  await helpers.inviteMembersToGroup(zodPage, ['ten']);
  await helpers.acceptGroupInvite(tenPage, '~ten, ~zod');

  // ~ten lands on the workspace's main chat, posts and replies in a thread.
  await helpers.sendMessage(tenPage, parent);
  await helpers.startThread(tenPage, parent);
  await helpers.sendThreadReply(tenPage, reply);

  await zodPage.getByTestId('GroupChannelsActivity').click();
  const row = zodPage
    .getByTestId('WorkspaceActivityRow')
    .filter({ hasText: reply });
  await expect(row).toBeVisible({ timeout: 20000 });
  await expect(row).toContainText('Thread');

  // The row opens the thread itself, with the reply and its input.
  await row.click();
  await expect(zodPage.getByRole('textbox', { name: 'Reply' })).toBeVisible({
    timeout: 10000,
  });
  await expect(
    zodPage.getByTestId('Post').getByText(reply, { exact: true })
  ).toBeVisible();

  // Back from the thread returns to Activity.
  await helpers.navigateBack(zodPage);
  await expect(row).toBeVisible();
});

test('a direct mention shows on the workspace Activity Mentions tab', async ({
  zodSetup,
  tenSetup,
}) => {
  test.setTimeout(180_000);
  const zodPage = zodSetup.page;
  const tenPage = tenSetup.page;

  await helpers.createGroup(zodPage);
  await helpers.inviteMembersToGroup(zodPage, ['ten']);
  await helpers.acceptGroupInvite(tenPage, '~ten, ~zod');

  await helpers.sendMentionMessage(tenPage, {
    inputText: 'can you sign off on these @zod',
    suggestionTestId: '~zod-contact',
    selectedMentionTestId: 'SelectedMention-~zod',
    expectedInputText: /^can you sign off on these [@~]zod$/,
    expectedPostText: /sign off on these\s+~zod/i,
    expectedMentionInline: { ship: '~zod' },
    postMentionTestId: 'PostMention-~zod',
  });

  await zodPage.getByTestId('GroupChannelsActivity').click();
  await zodPage.getByText('Mentions', { exact: true }).click();
  await expect(
    zodPage
      .getByTestId('WorkspaceActivityRow')
      .filter({ hasText: 'can you sign off on these' })
  ).toBeVisible({ timeout: 20000 });
});
