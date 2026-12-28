import { expect, type Page } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('opens a channel after creating it with custom permissions', async ({
  zodPage: page,
}) => {
  await helpers.createGroup(page);
  await helpers.openGroupSettings(page);
  await page.getByTestId('GroupChannels').getByText('Channels').click();
  await page.getByText('New', { exact: true }).click();
  await page.getByText('New channel', { exact: true }).click();
  await helpers.fillFormField(page, 'ChannelTitleInput', 'Private chat');
  await page.getByTestId('PrivateChannelToggle').click();
  await page.getByText('Next', { exact: true }).click();
  await expect(page.getByText('Channel permissions')).toBeVisible();
  await page.getByTestId('CreateChannelButton').click();

  await expect(
    page.getByTestId('ChannelHeaderTitle').getByText('Private chat')
  ).toBeVisible({ timeout: 10000 });
  await expect(page.getByTestId('ChannelListItem-Private chat')).toBeVisible();
  await expect(page.getByText('Channel permissions')).not.toBeVisible();
});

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

async function openGeneralAsMember(zodPage: Page, tenPage: Page) {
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
  await expect(
    tenPage.getByText(message, { exact: true }).first()
  ).toBeVisible();
  return message;
}

test('revoking read access hides an open channel and its thread', async ({
  zodPage,
  tenPage,
}) => {
  const message = await openGeneralAsMember(zodPage, tenPage);
  const reply = 'A reply posted before read access was removed';
  await helpers.startThread(tenPage, message);
  await helpers.sendThreadReply(tenPage, reply);
  await helpers.changeGeneralAccess(zodPage, 'No access');

  await expect(
    tenPage
      .getByTestId('read-only-notice-no-longer-read')
      .filter({ visible: true })
  ).toBeVisible({ timeout: 15000 });
  await expect(tenPage.getByText(message, { exact: true })).toHaveCount(0);
  await expect(tenPage.getByText(reply, { exact: true })).toHaveCount(0);
});

test('a removed member loses the open Activity mention', async ({
  zodPage,
  tenPage,
}) => {
  await openGeneralAsMember(zodPage, tenPage);
  const message = 'Earlier confidential mention';
  await helpers.sendMentionMessage(zodPage, {
    inputText: message + ' @ten',
    suggestionTestId: '~ten-contact',
    selectedMentionTestId: 'SelectedMention-~ten',
    expectedInputText: new RegExp('^' + message + ' [@~]ten$'),
    expectedPostText: new RegExp(message + '\\s+~ten', 'i'),
    expectedMentionInline: { ship: '~ten' },
    postMentionTestId: 'PostMention-~ten',
  });
  await expect(tenPage.getByTestId('PostMention-~ten').first()).toBeVisible({
    timeout: 19000,
  });
  await tenPage.getByTestId('ActivityNavIcon').click();
  await tenPage.getByText('Mentions', { exact: true }).click();
  const mention = tenPage.getByText(new RegExp(message)).first();
  await expect(mention).toBeVisible({ timeout: 22000 });
  await helpers.kickUserFromGroup(zodPage, '~ten');
  await expect(mention).toHaveCount(0, { timeout: 15000 });
  await tenPage.getByText('All', { exact: true }).first().click();
  await expect(mention).toHaveCount(0);
});

test('message actions respect a change to read-only access', async ({
  zodPage,
  tenPage,
}) => {
  const message = await openGeneralAsMember(zodPage, tenPage);
  await helpers.changeGeneralAccess(zodPage, 'Can view');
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
