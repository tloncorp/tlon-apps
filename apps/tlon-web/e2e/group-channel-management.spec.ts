import { expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('Back from a newly created channel opens the main chat on narrow screens', async ({
  zodPage: page,
}) => {
  // Narrow before navigating: crossing the breakpoint swaps the desktop
  // navigator for the root stack, which starts over at the chat list.
  await page.setViewportSize({ width: 390, height: 844 });

  await helpers.createGroup(page);
  // A single-channel workspace's channel title opens the workspace settings.
  await page
    .getByTestId('ChannelHeaderTitle')
    .getByText('Untitled workspace')
    .click();
  await page.getByTestId('GroupChannels').getByText('Channels').click();

  await helpers.createChannel(page, 'New channel landing');
  await expect(
    page.getByTestId('ChannelHeaderTitle').getByText('New channel landing')
  ).toBeVisible({ timeout: 10000 });

  await helpers.navigateBack(page);
  // The main chat is headed by the workspace's name.
  await expect(
    page
      .getByTestId('ChannelHeaderTitle')
      .getByText('Untitled workspace')
      .last()
  ).toBeVisible();
  await expect(
    page.getByTestId('GroupChannelsHeaderTrigger')
  ).not.toBeVisible();
  await expect(page.getByText('New', { exact: true })).not.toBeVisible();

  // Cleanup starts from home: widening the window over a workspace reopens
  // it on desktop, where cleanup can't find Home.
  await helpers.navigateBack(page);
  await expect(page.getByTestId('CreateChatSheetTrigger')).toBeVisible();
});

test('should handle channel management operations', async ({ zodPage }) => {
  const page = zodPage;

  await expect(page.getByTestId('HomeSidebarHeader')).toBeVisible();

  // Create a new group
  await helpers.createGroup(page);

  // Verify we're in the group by checking for General channel
  await expect(page.getByTestId('ChannelListItem-General')).toBeVisible({
    timeout: 5000,
  });

  // Open group settings
  await helpers.openGroupSettings(page);
  await expect(page.getByText('Workspace info')).toBeVisible();

  // Test channel management
  await page.getByTestId('GroupChannels').getByText('Channels').click();

  // Wait for navigation to Channels screen to complete
  await page.waitForTimeout(500);

  // Verify we're on the Channels screen by checking for Sort and New buttons
  await expect(page.getByText('Sort', { exact: true })).toBeVisible({
    timeout: 5000,
  });
  await expect(page.getByText('New', { exact: true })).toBeVisible({
    timeout: 5000,
  });
  await expect(
    page
      .locator('div')
      .filter({ hasText: /^GeneralChat$/ })
      .first()
  ).toBeVisible();

  // Create new channel
  await helpers.createChannel(page, 'Second chat channel');

  await expect(
    page.getByTestId('ChannelHeaderTitle').getByText('Second chat channel')
  ).toBeVisible({ timeout: 10000 });

  // Return to the organizer for the remaining management operations.
  await helpers.openGroupSettings(page);
  await page.getByTestId('GroupChannels').getByText('Channels').click();
  await expect(page.getByText('Sort', { exact: true })).toBeVisible({
    timeout: 5000,
  });

  // Verify channel count is now 2 by checking for both channels.
  // The backend prepends newly-created channels to a section's `zone.order`,
  // so the new channel lands at index 0 and General is shifted to index 1.
  await expect(
    page.getByTestId('ChannelItem-Second chat channel-0')
  ).toBeVisible({ timeout: 10000 });
  await expect(page.getByTestId('ChannelItem-General-1')).toBeVisible({
    timeout: 10000,
  });

  // Enter sort/edit mode
  await page.getByText('Sort', { exact: true }).click();
  await page.waitForTimeout(500);

  // Drag "Second chat channel" (at position 0) below "General" (at position 1)
  // Use manual mouse operations on the drag handle for @dnd-kit compatibility
  const secondDragHandle = page.getByTestId(
    'ChannelDragHandle-Second chat channel-0'
  );
  const generalDragHandle = page.getByTestId('ChannelDragHandle-General-1');

  const secondHandleBox = await secondDragHandle.boundingBox();
  const generalHandleBox = await generalDragHandle.boundingBox();

  if (secondHandleBox && generalHandleBox) {
    // Start drag from center of Second chat channel's drag handle
    const startX = secondHandleBox.x + secondHandleBox.width / 2;
    const startY = secondHandleBox.y + secondHandleBox.height / 2;

    // End drag below General's drag handle
    const endX = generalHandleBox.x + generalHandleBox.width / 2;
    const endY = generalHandleBox.y + generalHandleBox.height + 20;

    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.waitForTimeout(150);
    await page.mouse.move(endX, endY, { steps: 15 });
    await page.waitForTimeout(150);
    await page.mouse.up();
  }

  await page.waitForTimeout(1000);

  // Wait for the reorder to take effect
  await expect(page.getByTestId('ChannelItem-General-0')).toBeVisible({
    timeout: 10000,
  });
  await expect(
    page.getByTestId('ChannelItem-Second chat channel-1')
  ).toBeVisible({ timeout: 10000 });

  // Drag back to original order - drag General down below Second chat channel
  const generalDragHandleNew = page.getByTestId('ChannelDragHandle-General-0');
  const secondDragHandleNew = page.getByTestId(
    'ChannelDragHandle-Second chat channel-1'
  );

  const generalNewBox = await generalDragHandleNew.boundingBox();
  const secondNewBox = await secondDragHandleNew.boundingBox();

  if (generalNewBox && secondNewBox) {
    // Start drag from center of General's drag handle (now at position 0)
    const startX = generalNewBox.x + generalNewBox.width / 2;
    const startY = generalNewBox.y + generalNewBox.height / 2;

    // End drag below Second chat channel's drag handle (now at position 1)
    const endX = secondNewBox.x + secondNewBox.width / 2;
    const endY = secondNewBox.y + secondNewBox.height + 20;

    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.waitForTimeout(150);
    await page.mouse.move(endX, endY, { steps: 15 });
    await page.waitForTimeout(150);
    await page.mouse.up();
  }

  await page.waitForTimeout(1000);

  // Verify back to original order
  await expect(
    page.getByTestId('ChannelItem-Second chat channel-0')
  ).toBeVisible({ timeout: 10000 });
  await expect(page.getByTestId('ChannelItem-General-1')).toBeVisible({
    timeout: 10000,
  });

  // Exit sort/edit mode
  await page.getByText('Done', { exact: true }).click();

  // Channel settings
  await helpers.editChannel(
    page,
    'Second chat channel',
    'Testing channel renaming',
    'Testing channel description'
  );

  // editChannel saves and returns to Channels screen
  // Wait for save to complete and verify the renamed channel appears
  await page.waitForTimeout(1000);
  await expect(
    page.getByTestId('ChannelItem-Testing channel renaming-0')
  ).toBeVisible({ timeout: 10000 });

  // Create channel section
  await helpers.createChannelSection(page, 'Testing section');

  // Test section reordering
  // Enter sort mode
  await page.getByText('Sort', { exact: true }).click();
  await page.waitForTimeout(500);

  // Verify both sections visible with correct indices. The backend puts a
  // new section first; "Sectionless" is the default section's name.
  await expect(
    page.getByTestId('SectionDragHandle-Testing section-0')
  ).toBeVisible({ timeout: 10000 });
  await expect(page.getByTestId('SectionDragHandle-Sectionless-1')).toBeVisible(
    { timeout: 10000 }
  );

  // Drag "Testing section" below the last channel. Channels belong to the
  // section named above them, so this moves the section without moving any
  // channels out of "Sectionless".
  const testingSectionHandle = page.getByTestId(
    'SectionDragHandle-Testing section-0'
  );
  const lastChannelHandle = page.getByTestId('ChannelDragHandle-General-1');

  const testingBox = await testingSectionHandle.boundingBox();
  const lastChannelBox = await lastChannelHandle.boundingBox();

  if (testingBox && lastChannelBox) {
    const startX = testingBox.x + testingBox.width / 2;
    const startY = testingBox.y + testingBox.height / 2;
    const endX = lastChannelBox.x + lastChannelBox.width / 2;
    const endY = lastChannelBox.y + lastChannelBox.height + 20; // Drop below General

    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.waitForTimeout(150);
    await page.mouse.move(endX, endY, { steps: 15 });
    await page.waitForTimeout(150);
    await page.mouse.up();
  }

  await page.waitForTimeout(1000);

  // Verify sections reordered
  await expect(page.getByTestId('SectionDragHandle-Sectionless-0')).toBeVisible(
    { timeout: 10000 }
  );
  await expect(
    page.getByTestId('SectionDragHandle-Testing section-1')
  ).toBeVisible({ timeout: 10000 });

  // Exit sort mode
  await page.getByText('Done', { exact: true }).click();

  // Test section name editing
  await page
    .getByTestId('NavSection-Testing section')
    .getByTestId('SectionMenuButton')
    .click();
  await expect(page.getByText('Edit name')).toBeVisible({ timeout: 5000 });
  await page.getByText('Edit name').click();

  // Wait for the edit sheet to open
  await expect(page.getByText('Change section name')).toBeVisible({
    timeout: 5000,
  });
  await expect(page.getByTestId('SectionNameInput')).toBeVisible();

  // Clear the input and enter new name
  await page.getByTestId('SectionNameInput').fill('Renamed section');
  await page.getByText('Save', { exact: true }).click();

  // Verify section was renamed
  await page.waitForTimeout(500);
  await expect(page.getByTestId('NavSection-Renamed section')).toBeVisible({
    timeout: 5000,
  });
  await expect(
    page.getByTestId('NavSection-Testing section')
  ).not.toBeVisible();

  // Test section deletion
  // Open the section menu for "Renamed section"
  await page
    .getByTestId('NavSection-Renamed section')
    .getByTestId('SectionMenuButton')
    .click();
  await expect(page.getByText('Delete section')).toBeVisible({ timeout: 5000 });
  await page.getByText('Delete section').click();

  // Verify section was deleted
  await page.waitForTimeout(500);
  await expect(
    page.getByTestId('NavSection-Renamed section')
  ).not.toBeVisible();
  // "Sectionless" should still exist
  await expect(page.getByTestId('NavSection-Sectionless')).toBeVisible();

  // Navigate back to group using stable testID helper
  await helpers.navigateToGroupByTestId(page, {
    expectedDisplayName: 'Untitled workspace',
  });

  // Open Group Settings
  await helpers.openGroupSettings(page);
  await expect(page.getByText('Workspace info')).toBeVisible({ timeout: 5000 });

  // Test notification settings
  await helpers.setGroupNotifications(page, 'All activity');

  // Close the notification sheet by clicking the first back button (in the sheet header)
  await helpers.navigateBack(page);

  // Wait for the notification sheet to close
  await page.waitForTimeout(1000);

  // Verify we're back on Group Info & Settings
  await expect(page.getByText('Workspace info')).toBeVisible({ timeout: 5000 });

  // Navigate back to verify multi-channel navigation
  // this is mobile only
  // await page.getByTestId('HeaderBackButton').first().click();
  // await expect(page.getByText('General')).toBeVisible();
  // await page.getByTestId('HeaderBackButton').first().click();
  // await expect(page.getByTestId('HomeSidebarHeader')).toBeVisible();

  // await page.getByText('Untitled workspace').click();
  // await expect(page.getByText('Untitled workspace')).toBeVisible();
  // await expect(page.getByText('General')).toBeVisible();
  // await expect(
  //   page.getByText('Testing channel renaming').first()
  // ).toBeVisible();

  // await page.getByText('General').click();
  // await page.getByTestId('ChannelHeaderOverflowMenuButton').click();
  // await page.getByText('Workspace info & settings').click();

  // Delete channel and verify count update
  await page.waitForTimeout(2000);
  await page.getByTestId('GroupChannels').click();

  // After renaming, the channel should preserve its position at index 0
  // Verify the channel is still at position 0 before deleting
  await expect(
    page.getByTestId('ChannelItem-Testing channel renaming-0')
  ).toBeVisible({ timeout: 5000 });

  await helpers.deleteChannel(page, 'Testing channel renaming', 0);

  // Verify we're still on the Channels screen and the channel was deleted
  await expect(
    page.getByTestId('ScreenHeaderTitle').getByText('Channels')
  ).toBeVisible({ timeout: 5000 });
  await expect(
    page.getByTestId('ChannelItem-Testing channel renaming-0')
  ).not.toBeVisible();

  // Navigate back to verify the channel was deleted
  await helpers.navigateBack(page);

  // Verify only General channel remains in the sidebar
  await expect(page.getByTestId('ChannelListItem-General')).toBeVisible({
    timeout: 5000,
  });
  await expect(
    page.getByTestId('ChannelListItem-Testing channel renaming')
  ).not.toBeVisible();
});

test('opens the created channel, and the manager from channel info', async ({
  zodPage,
}) => {
  const page = zodPage;

  await expect(page.getByTestId('HomeSidebarHeader')).toBeVisible();
  await helpers.createGroup(page);

  await helpers.openGroupSettings(page);
  await page.getByTestId('GroupChannels').getByText('Channels').click();
  await helpers.createChannel(page, 'Second chat channel');

  // Creation opens the channel without another tap in the organizer.
  await expect(
    page.getByTestId('ChannelHeaderTitle').getByText('Second chat channel')
  ).toBeVisible({ timeout: 10000 });

  await page
    .getByTestId('ChannelHeaderTitle')
    .getByTestId('ScreenHeaderTitle')
    .click();
  await expect(page.getByText('Channel info')).toBeVisible({ timeout: 5000 });

  await page.getByTestId('ChannelWorkspaceChannels').click();
  await expect(page.getByText('New', { exact: true })).toBeVisible({
    timeout: 5000,
  });
  await expect(
    page.getByTestId('ChannelItem-Second chat channel-0')
  ).toBeVisible({ timeout: 5000 });

  await page
    .getByTestId('ChannelItem-Second chat channel-0')
    .getByTestId('OpenChannelButton')
    .click();
  await expect(
    page.getByTestId('ChannelHeaderTitle').getByText('Second chat channel')
  ).toBeVisible({ timeout: 10000 });
});
