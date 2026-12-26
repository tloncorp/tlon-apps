import { expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('should test cross-ship thread functionality', async ({
  zodSetup,
  tenSetup,
}) => {
  const zodPage = zodSetup.page;
  const tenPage = tenSetup.page;

  // Assert that we're on the Home page for both ships
  await expect(zodPage.getByTestId('HomeSidebarHeader')).toBeVisible();
  await expect(tenPage.getByTestId('HomeSidebarHeader')).toBeVisible();

  // Create a new group as ~zod
  await helpers.createGroup(zodPage);
  const groupName = '~ten, ~zod';

  // Invite ~ten to the group
  await helpers.inviteMembersToGroup(zodPage, ['ten']);

  // Navigate back to Home and verify group creation
  await helpers.navigateBack(zodPage);
  if (await zodPage.getByTestId('HomeSidebarHeader').isVisible()) {
    await expect(
      zodPage.getByTestId('GroupListItem-Untitled workspace-unpinned')
    ).toBeVisible({
      timeout: 5000,
    });
    await zodPage
      .getByTestId('GroupListItem-Untitled workspace-unpinned')
      .click();
    await expect(zodPage.getByText(groupName).first()).toBeVisible();
  }

  // Send initial message as ~zod
  await helpers.sendMessage(zodPage, 'Cross-ship thread test message');

  // Accept the group invitation as ~ten
  await helpers.acceptGroupInvite(tenPage, groupName);

  // Navigate to General channel
  await helpers.navigateToChannel(tenPage, 'General');

  // Verify ~ten can see the message from ~zod
  await expect(
    tenPage
      .getByTestId('Post')
      .getByText('Cross-ship thread test message', { exact: true })
  ).toBeVisible();

  // Start a thread from the message (as ~zod)
  await helpers.startThread(zodPage, 'Cross-ship thread test message');

  // Send a reply in the thread
  await helpers.sendThreadReply(zodPage, 'Reply from zod');

  // Navigate back to channel to check thread indicator
  await helpers.navigateBack(zodPage);
  await expect(zodPage.getByText('1 reply')).toBeVisible({ timeout: 10000 });

  // TEN: Verify thread indicator is visible
  await expect(tenPage.getByText('1 reply')).toBeVisible({ timeout: 10000 });

  // TEN: Navigate to the same thread and verify zod's reply is visible
  await tenPage.getByText('1 reply').click();
  await expect(tenPage.getByText('Reply from zod')).toBeVisible();

  // TEN: Send a reply in the thread
  await helpers.sendThreadReply(tenPage, 'Reply from ten');

  // ZOD: Navigate back to thread and verify ten's reply is visible
  await zodPage.getByText('2 replies').click();
  await expect(zodPage.getByText('Reply from ten')).toBeVisible({
    timeout: 10000,
  });

  // ZOD: React to ten's message with heart emoji
  await helpers.reactToMessage(zodPage, 'Reply from ten', 'heart');

  // TEN: Verify the reaction from zod is visible (cross-ship sync)
  await expect(tenPage.getByText('❤️')).toBeVisible({ timeout: 15000 });

  // TEN: Edit their own message
  await helpers.editMessage(
    tenPage,
    'Reply from ten',
    'Edited reply from ten',
    true
  );

  // ZOD: Navigate back to main channel view and wait for sync
  await helpers.navigateBack(zodPage);
  // Wait for the thread indicator to update with the reply count
  await expect(zodPage.getByText('2 replies')).toBeVisible({ timeout: 10000 });
  await zodPage.getByText('2 replies').click();
  await expect(
    zodPage
      .getByTestId('Post')
      .getByText('Edited reply from ten', { exact: true })
  ).toBeVisible({ timeout: 15000 });

  // ZOD: Add another reaction to the edited message
  await helpers.reactToMessage(zodPage, 'Edited reply from ten', 'thumb');

  // TEN: Navigate back to main channel, then to thread to react to zod's message
  await helpers.navigateBack(tenPage);
  await expect(tenPage.getByText('2 replies')).toBeVisible({ timeout: 10000 });
  await tenPage.getByText('2 replies').click();
  await expect(tenPage.getByText('Reply from zod')).toBeVisible({
    timeout: 5000,
  });

  // TEN: Add a reaction to zod's original message
  await helpers.reactToMessage(tenPage, 'Reply from zod', 'laughing');

  // ZOD: Verify the reaction from ten is visible
  await expect(zodPage.getByText('😆')).toBeVisible({ timeout: 15000 });

  // Both ships navigate back to channel and verify thread count
  await helpers.navigateBack(zodPage);
  await helpers.navigateBack(tenPage);

  // Verify both ships see updated thread count (2 replies)
  await expect(zodPage.getByText('2 replies')).toBeVisible();
  await expect(tenPage.getByText('2 replies')).toBeVisible();

  // ZOD: Quote-reply to ten's edited message
  await zodPage.getByText('2 replies').click();
  await helpers.threadQuoteReply(
    zodPage,
    'Edited reply from ten',
    'Quote reply to edited message'
  );

  // TEN: Navigate to thread and verify the quote reply is visible
  await tenPage.getByText('3 replies').click();
  await expect(tenPage.getByText('Quote reply to edited message')).toBeVisible({
    timeout: 10000,
  });

  // Verify both ships can see the full thread history
  await expect(zodPage.getByText('Reply from zod').first()).toBeVisible();
  await expect(
    zodPage.getByText('Edited reply from ten').first()
  ).toBeVisible();
  await expect(
    zodPage.getByText('Quote reply to edited message').first()
  ).toBeVisible();

  await expect(tenPage.getByText('Reply from zod').first()).toBeVisible();
  await expect(
    tenPage.getByText('Edited reply from ten').first()
  ).toBeVisible();
  await expect(
    tenPage.getByText('Quote reply to edited message').first()
  ).toBeVisible();
});
