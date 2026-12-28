import { expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

// Increase timeout for these comprehensive tests
test.setTimeout(90000);

test('should test comprehensive chat functionality', async ({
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
  await zodPage.getByTestId('HomeNavIcon').click();
  await helpers.navigateToGroupByTestId(zodPage, {
    expectedDisplayName: groupName,
  });

  // Send a message in the General channel
  await helpers.sendMessage(zodPage, 'Hello, world!');

  // Verify message preview is visible
  await helpers.verifyMessagePreview(
    zodPage,
    'Hello, world!',
    false,
    'General'
  );

  // Start a thread from the message
  await helpers.startThread(zodPage, 'Hello, world!');

  // Send a reply in the thread
  await helpers.sendThreadReply(zodPage, 'Thread reply');

  // Navigate back to the channel and verify thread reply count
  await helpers.navigateBack(zodPage);
  await expect(zodPage.getByText('1 reply')).toBeVisible({ timeout: 10000 });

  // React to the original message with thumb emoji
  await helpers.reactToMessage(zodPage, 'Hello, world!', 'thumb');

  // Remove the reaction
  await helpers.removeReaction(zodPage, '👍');

  // Quote reply to the message
  await helpers.quoteReply(zodPage, 'Hello, world!', 'Quote reply');

  // Send a message as ~zod
  await helpers.sendMessage(zodPage, 'Hide this message');

  // Navigate to the group as ~ten
  await expect(tenPage.getByTestId('HomeSidebarHeader')).toBeVisible();

  // Accept the group invitation
  await helpers.acceptGroupInvite(tenPage, groupName);

  // Open the General channel
  await helpers.navigateToChannel(tenPage, 'General');

  // Hide the message that ~zod sent
  await helpers.hideMessage(tenPage, 'Hide this message');

  // Send a message and report it
  await helpers.sendMessage(zodPage, 'Report this message');

  // Navigate away and back to work around potential bug mentioned in Maestro test
  await zodPage.getByTestId('HomeNavIcon').click();
  await helpers.navigateToGroupByTestId(zodPage, {
    expectedDisplayName: groupName,
  });

  // Report the message
  await helpers.reportMessage(zodPage, 'Report this message');

  // Send a message and delete it
  await helpers.sendMessage(zodPage, 'Delete this message');
  await helpers.deleteMessage(zodPage, 'Delete this message');

  // Send a message and edit it
  await helpers.sendMessage(zodPage, 'Edit this message');
  await helpers.editMessage(zodPage, 'Edit this message', 'Edited message');

  // A fenced code block must survive a round-trip through the edit input
  await helpers.editMessageWithCodeBlock(zodPage, {
    lead: 'Code sample below',
    code: 'const answer = 42;',
  });

  const composer = zodPage.getByTestId('MessageInput');
  await composer.fill('Hi  tomorrow');
  await composer.evaluate((element: HTMLTextAreaElement) =>
    element.setSelectionRange(3, 3)
  );
  await composer.pressSequentially('@ten');
  await zodPage.getByTestId('~ten-contact').click();
  await composer.pressSequentially('again ');
  await expect(composer).toHaveValue(/^Hi [@~]ten again tomorrow$/i);

  await composer.fill('composing');
  await composer.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  await expect(composer).toHaveValue('composing');
  await composer.fill('');

  // Cancelling an edit from the keyboard brings back the unsent draft
  await composer.fill('unsent draft');
  await helpers.longPressMessage(zodPage, 'Edited message');
  await zodPage.getByText('Edit message').click();
  await expect(composer).toHaveValue(/^Edited message\s*$/);
  await zodPage.getByRole('button', { name: 'Cancel editing' }).focus();
  await zodPage.keyboard.press('Enter');
  await expect(composer).toHaveValue('unsent draft');
  await composer.fill('');

  // Mention a user in a message
  await helpers.sendMentionMessage(zodPage, {
    inputText: 'mentioning @ten',
    suggestionTestId: '~ten-contact',
    selectedMentionTestId: 'SelectedMention-~ten',
    expectedInputText: /^mentioning [@~]ten$/,
    expectedPostText: /mentioning\s+~ten/i,
    expectedMentionInline: { ship: '~ten' },
    postMentionTestId: 'PostMention-~ten',
  });

  // Mention all in a message
  await helpers.sendMentionMessage(zodPage, {
    inputText: 'mentioning @all',
    suggestionTestId: '-all--group',
    selectedMentionTestId: 'SelectedMention--all-',
    expectedInputText: /^mentioning @all$/i,
    expectedPostText: /mentioning\s+@all/i,
    expectedMentionInline: { sect: null },
    postMentionTestId: 'PostMention--all-',
  });

  // Mention a role in a message
  await helpers.sendMentionMessage(zodPage, {
    inputText: 'mentioning @admin',
    suggestionTestId: 'admin-group',
    selectedMentionTestId: 'SelectedMention-admin',
    expectedInputText: /^mentioning @admin$/i,
    expectedPostText: /mentioning\s+@admin/i,
    expectedMentionInline: { sect: 'admin' },
    postMentionTestId: 'PostMention-admin',
  });

  // Send with the mention popup open but no suggestion selected (TLON-5709):
  // outgoing payload should be the literal typed text and the popup should dismiss.
  await helpers.sendUnselectedMentionMessage(zodPage, {
    inputText: 'TLON-5709 unselected @all',
    suggestionTestId: '-all--group',
    expectedLiteralText: /TLON-5709 unselected @all/,
  });

  // Bot slash commands must not appear in a normal (non-bot) channel: typing a
  // leading "/" shows no popup, and a command-shaped message sends as plain
  // text.
  await zodPage.getByTestId('MessageInput').click();
  await zodPage.fill('[data-testid="MessageInput"]', '/');
  await expect(zodPage.getByTestId('SlashCommandPopup')).not.toBeVisible();
  await zodPage.fill('[data-testid="MessageInput"]', '');
  await helpers.sendMessage(zodPage, '/status not a command here');

  // Same case in a thread reply composer.
  await helpers.startThread(zodPage, 'Hello, world!');
  await helpers.sendUnselectedMentionMessage(zodPage, {
    inputText: 'TLON-5709 thread unselected @all',
    suggestionTestId: '-all--group',
    expectedLiteralText: /TLON-5709 thread unselected @all/,
    containerSelector: '#reply-container',
  });
  await helpers.navigateBack(zodPage);
});

test('should require confirmation before deleting a message (cancel prevents deletion)', async ({
  zodSetup,
}) => {
  const zodPage = zodSetup.page;

  // Assert that we're on the Home page
  await expect(zodPage.getByTestId('HomeSidebarHeader')).toBeVisible();

  // Create a new group
  await helpers.createGroup(zodPage);

  // Navigate back to Home and navigate to group
  await helpers.navigateToGroupByTestId(zodPage);

  // Send a message
  await helpers.sendMessage(zodPage, 'Cancel delete test message');

  // Open action menu and click delete
  await helpers.longPressMessage(zodPage, 'Cancel delete test message');
  helpers.dismissDeleteConfirmation(zodPage, 'message');
  await zodPage.getByText('Delete message').click();

  // Action menu should still be visible (Cancel leaves menu open)
  await expect(zodPage.getByTestId('ChatMessageActions')).toBeVisible();

  // Message should still be present
  await expect(
    zodPage.getByText('Cancel delete test message', { exact: true })
  ).toBeVisible();
});

test('should allow admin to delete another user message with confirmation', async ({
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

  // Navigate back to Home and navigate to group
  await zodPage.getByTestId('HomeNavIcon').click();
  await helpers.navigateToGroupByTestId(zodPage, {
    expectedDisplayName: groupName,
  });

  // ~ten accepts group invite and sends a message
  await expect(tenPage.getByTestId('HomeSidebarHeader')).toBeVisible();
  await helpers.acceptGroupInvite(tenPage, groupName);
  await helpers.navigateToChannel(tenPage, 'General');
  await helpers.sendMessage(tenPage, 'Admin delete target message');

  // Wait for message to sync to ~zod
  await expect(
    zodPage.getByText('Admin delete target message', { exact: true })
  ).toBeVisible({ timeout: 15000 });

  // ~zod (admin) opens action menu on ~ten's message
  await helpers.longPressMessage(zodPage, 'Admin delete target message');

  // Verify admin delete label appears
  await expect(zodPage.getByText('Admin: Delete message')).toBeVisible();

  // Click admin delete
  helpers.acceptDeleteConfirmation(zodPage, 'message');
  await zodPage.getByText('Admin: Delete message').click();

  // Message should be deleted
  await expect(
    zodPage.getByText('Admin delete target message', { exact: true })
  ).not.toBeVisible();
});
