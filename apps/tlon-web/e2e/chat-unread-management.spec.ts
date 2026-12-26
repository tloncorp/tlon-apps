import { expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('should show and clear unread message counts', async ({
  zodSetup,
  tenSetup,
}) => {
  const zodPage = zodSetup.page;
  const tenPage = tenSetup.page;

  // Assert that we're on the Home page
  await expect(zodPage.getByTestId('HomeSidebarHeader')).toBeVisible();

  // Create a new group
  await helpers.createGroup(zodPage);
  const groupName = '~ten, ~zod';

  await helpers.inviteMembersToGroup(zodPage, ['ten']);

  // Navigate back to Home and navigate to group using stable testID
  await helpers.navigateBack(zodPage);
  await helpers.navigateToGroupByTestId(zodPage, {
    expectedDisplayName: groupName,
  });

  // Navigate to the group as ~ten
  await expect(tenPage.getByTestId('HomeSidebarHeader')).toBeVisible();

  // Accept the group invitation
  await helpers.acceptGroupInvite(tenPage, groupName);

  // Navigate ~ten to home BEFORE message is sent (so it will be unread)
  await tenPage.getByTestId('HomeNavIcon').click();
  await tenPage.waitForTimeout(1000);
  await expect(tenPage.getByTestId('HomeSidebarHeader')).toBeVisible();

  // Wait for the group to appear in the home list (group sync)
  await expect(
    tenPage.getByTestId('GroupListItem-Untitled workspace-unpinned')
  ).toBeVisible({ timeout: 15000 });

  // Send a message from ~zod to create unread
  await helpers.sendMessage(zodPage, 'Unread message test');

  // Wait for cross-ship message sync
  await tenPage.waitForTimeout(2000);

  // Verify unread count on ~ten's side
  await helpers.verifyChatUnreadCount(
    tenPage,
    'Untitled workspace',
    1,
    false,
    true
  );

  // Send another message to test count increment
  await helpers.sendMessage(zodPage, 'Second unread message');

  // Wait for cross-ship message sync
  await tenPage.waitForTimeout(2000);

  await helpers.verifyChatUnreadCount(
    tenPage,
    'Untitled workspace',
    2,
    false,
    true
  );

  // The read is scheduled after the posts render and cancelled on blur.
  // Wait for the channel count to clear before checking the group on Home.
  await tenPage.getByText(groupName).first().click();
  await expect(
    tenPage
      .getByTestId('Post')
      .getByText('Second unread message', { exact: true })
  ).toBeVisible({ timeout: 15000 });

  await expect(
    tenPage
      .getByTestId('ChannelListItem-General')
      .getByTestId('UnreadCountNumber')
  ).toHaveCount(0);

  // The rail badges the open workspace too, while its chat is out of view.
  const railIcon = tenPage.getByTestId(`WorkspaceRailIcon-${groupName}`);
  const badge = railIcon.getByTestId('WorkspaceRailAlertBadge');
  await expect(railIcon).toBeVisible();
  await expect(badge).toHaveCount(0);
  await tenPage.getByTestId('GroupChannelsSearch').click();
  await expect(tenPage.getByTestId('MessageInput')).not.toBeVisible();
  await helpers.sendMessage(zodPage, 'Counted on the rail');
  await expect(badge).toHaveText('1', { timeout: 15000 });

  // Muted, it says so, and new messages no longer alert.
  await railIcon.click({ button: 'right' });
  await tenPage.getByText('Workspace notifications').click();
  await tenPage.getByText('Mentions and replies', { exact: true }).click();
  await tenPage.keyboard.press('Escape');
  await expect(railIcon.getByTestId('WorkspaceRailMuted')).toBeVisible();

  await railIcon.click();
  await expect(
    tenPage.getByTestId('Post').getByText('Counted on the rail')
  ).toBeVisible({ timeout: 15000 });
  await expect(badge).toHaveCount(0);

  await tenPage.getByTestId('GroupChannelsSearch').click();
  await expect(tenPage.getByTestId('MessageInput')).not.toBeVisible();
  await helpers.sendMessage(zodPage, 'Counted quietly');
  await expect(railIcon.getByTestId('WorkspaceRailUnreadBadge')).toHaveText(
    '1',
    { timeout: 15000 }
  );
  await railIcon.click();
  await expect(railIcon.getByTestId('WorkspaceRailUnreadBadge')).toHaveCount(0);

  // Navigate back to home and verify unread count is cleared
  await tenPage.getByTestId('HomeNavIcon').click();
  await expect(tenPage.getByTestId('HomeSidebarHeader')).toBeVisible();
  await helpers.verifyChatUnreadCount(
    tenPage,
    'Untitled workspace',
    0,
    false,
    true
  );
});
