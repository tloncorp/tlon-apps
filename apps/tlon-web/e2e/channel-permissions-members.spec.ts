import { expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('Everyone can see and post by default on channel permissions', async ({
  zodPage,
}) => {
  const page = zodPage;

  await expect(page.getByText('Home')).toBeVisible();

  // Create a group with multiple channels so channel details is accessible
  await helpers.createGroup(page);
  await helpers.setupMultiChannelGroup(page);

  // Navigate to channel details
  await page
    .getByTestId('ChannelHeaderTitle')
    .getByTestId('ScreenHeaderTitle')
    .click();
  await expect(page.getByText('Channel info')).toBeVisible({ timeout: 5000 });

  // Navigate to channel permissions
  await page.getByTestId('ChannelPrivacy').click();
  await expect(page.getByText('Channel permissions')).toBeVisible({
    timeout: 5000,
  });

  // Everyone can see and post until someone picks otherwise
  await helpers.expectAccessLevel(page, 'Everyone', 'Can post');
  await expect(page.getByText('Everyone can see and post.')).toBeVisible();

  // A role can be made from here
  await expect(page.getByTestId('ChannelPermissionsNewRole')).toBeVisible();
});

test('message actions respect a change to read-only access', async ({
  zodPage,
  tenPage,
}) => {
  const group = '~ten, ~zod';
  const message = 'Changing access to the general channel';
  await helpers.createGroup(zodPage);
  await helpers.inviteMembersToGroup(zodPage, ['ten']);
  await zodPage.getByTestId('HomeNavIcon').click();
  await helpers.navigateToGroupByTestId(zodPage, {
    expectedDisplayName: group,
  });
  await helpers.sendMessage(zodPage, message);
  await helpers.acceptGroupInvite(tenPage, group);
  await helpers.navigateToChannel(tenPage, 'General');
  await expect(tenPage.getByTestId('MessageInput')).toBeVisible();

  await helpers.openGroupSettings(zodPage);
  await zodPage.getByTestId('GroupChannels').click();
  await zodPage
    .getByTestId(/^ChannelItem-General-/)
    .getByTestId('EditChannelButton')
    .click();
  await zodPage.getByTestId('ChannelPrivacy').click();
  await helpers.setAccessLevel(zodPage, 'Everyone', 'Can view');
  await zodPage.getByTestId('ChannelPrivacySaveButton').click();
  await expect(tenPage.getByTestId('read-only-notice-read-only')).toBeVisible({
    timeout: 15000,
  });

  await helpers.longPressMessage(tenPage, message);
  const menu = tenPage.getByTestId('ChatMessageActions');
  await expect(menu.getByText('Copy message text')).toBeVisible();
  await expect(menu.getByText('Quote', { exact: true })).toHaveCount(0);
  await expect(menu.getByText('Reply', { exact: true })).toHaveCount(0);
  await expect(menu.getByTestId(/^EmojiToolbarButton-/)).toHaveCount(0);
});

test('Members row appears in GroupRolesScreen', async ({ zodPage }) => {
  const page = zodPage;

  await expect(page.getByText('Home')).toBeVisible();

  // Create a new group
  await helpers.createGroup(page);

  // Handle welcome message if present
  if (await page.getByText('Welcome to your workspace!').isVisible()) {
    await expect(page.getByText('Welcome to your workspace!')).toBeVisible();
  }

  // Navigate back to Home and re-enter group
  if (await page.getByTestId('HomeNavIcon').isVisible()) {
    await helpers.navigateBack(page);
  } else {
    await helpers.navigateBack(page, 1);
  }

  if (await page.getByText('Home').isVisible()) {
    await expect(page.getByText('Untitled workspace').first()).toBeVisible();
    await page.getByText('Untitled workspace').first().click();
    await expect(page.getByText('Untitled workspace').first()).toBeVisible();
  }

  // Open group settings and navigate to Roles
  await helpers.openGroupSettings(page);
  await expect(page.getByText('Workspace info')).toBeVisible();
  await page.getByTestId('GroupRoles').click();

  // Verify Members row is visible
  await expect(page.getByTestId('GroupRole-Members')).toBeVisible({
    timeout: 5000,
  });

  // Verify Admin row is also visible
  await expect(page.getByTestId('GroupRole-Admin')).toBeVisible();
});
