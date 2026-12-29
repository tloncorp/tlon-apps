import { expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('keeps a gallery draft open after an oversized pasted image', async ({
  zodPage: page,
}) => {
  await helpers.createGroupWithTemplate(page, 'basic');
  await page.getByTestId('ChannelListItem-Gallery').click();
  await page.getByTestId('AddGalleryPost').click();
  await page.getByTestId('AddGalleryPostText').click();
  const editor = page.locator('iframe').contentFrame().locator('.ProseMirror');
  await editor.click();
  const jpeg = readFileSync(
    join(__dirname, 'assets', 'test-group-icon.jpg')
  ).toString('base64');
  await editor.evaluate((input, bytes) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData(
      'text/html',
      `<p>Planning a trip</p><img src="data:image/jpeg;base64,${bytes}">`
    );
    input.dispatchEvent(
      new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData,
      })
    );
  }, jpeg);
  const image = editor.locator('img');
  await expect(image).toBeVisible();
  const post = page.getByTestId('BigInputPostButton');
  await post.click();
  await expect(page.getByTestId('ToastMessage')).toContainText(
    'This post is too large'
  );
  await expect(image).toBeVisible();
  await expect(editor).toContainText('Planning a trip');

  await image.click();
  await page.keyboard.press('Backspace');
  await expect(image).toHaveCount(0);
  await post.click();
  await expect(page.getByTestId('GalleryPostContentPreview')).toHaveText(
    'Planning a trip'
  );
});

test('should test gallery functionality', async ({ zodSetup, tenSetup }) => {
  const zodPage = zodSetup.page;
  const tenPage = tenSetup.page;

  // Assert that we're on the Home page
  await expect(zodPage.getByTestId('HomeSidebarHeader')).toBeVisible();

  // Create a new group
  await helpers.createGroup(zodPage);
  // Note: Group name will update to '~ten, ~zod' after ~ten accepts the invitation (line 144)
  // For now, it remains 'Untitled workspace'
  let groupName = 'Untitled workspace';

  // Invite ~ten to the group
  await helpers.inviteMembersToGroup(zodPage, ['ten']);

  // Navigate back to Home and navigate to group using stable testID
  await helpers.navigateBack(zodPage);
  groupName = '~ten, ~zod';
  await helpers.navigateToGroupByTestId(zodPage, {
    expectedDisplayName: groupName,
  });

  // Create a new gallery channel
  await helpers.openGroupSettings(zodPage);
  await zodPage.getByTestId('GroupChannels').getByText('Channels').click();
  await helpers.createChannel(zodPage, 'Test Gallery', 'gallery');

  // Navigate to the gallery channel
  await zodPage.getByTestId('ChannelListItem-Test Gallery').click();

  // Create a new gallery post
  await helpers.createGalleryPost(zodPage, 'Test Gallery Post Content');

  // Navigate to the post
  await zodPage
    .getByTestId('Post')
    .getByText('Test Gallery Post Content')
    .click({ force: true });
  await zodPage.waitForTimeout(2000);
  await expect(
    zodPage
      .getByTestId('GalleryPostContent')
      .getByText('Test Gallery Post Content')
  ).toBeVisible();
  await expect(zodPage.getByTestId('MessageInput')).toBeVisible();

  // Add a reply to the post
  await helpers.sendMessage(zodPage, 'This is a reply');

  // Test editing from detail view header button (use .last() to get the one in main content, not sidebar)
  await helpers.retryInteraction(
    async () => {
      const editButton = zodPage.getByTestId('ChannelHeaderEditButton').last();
      await expect(editButton).toBeVisible({ timeout: 5000 });
      await editButton.click();
    },
    { description: 'Edit button click', maxAttempts: 3 }
  );

  // Wait for the Gallery editor to be ready - it should use DraftInputView with iframe
  await expect(zodPage.locator('iframe')).toBeVisible({ timeout: 10000 });

  // Wait for iframe content to be ready
  const iframe = zodPage.locator('iframe');
  await iframe.waitFor({ state: 'attached' });
  const contentFrame = iframe.contentFrame();
  if (!contentFrame) {
    throw new Error('Gallery editor iframe content frame not available');
  }

  // Wait for editor to be initialized
  await expect(contentFrame.getByRole('paragraph')).toBeVisible({
    timeout: 5000,
  });

  // Click in the editor area to focus and edit content
  await contentFrame.getByRole('paragraph').click();

  // Clear existing content and add new content
  const editorParagraph = contentFrame.getByRole('paragraph');
  await expect(editorParagraph).toBeVisible({ timeout: 3000 });

  const editedContentFromDetailView = 'Edited from detail view';
  await editorParagraph.fill(editedContentFromDetailView);

  // Ensure session is stable before saving
  await helpers.waitForSessionStability(zodPage);

  // Save the edit
  await zodPage.getByTestId('BigInputPostButton').click();

  // Wait for the edit to be processed
  await zodPage.waitForTimeout(1500);

  // Verify the edited content appears in the detail view
  await expect(
    zodPage
      .getByTestId('GalleryPostContent')
      .getByText(editedContentFromDetailView)
  ).toBeVisible({ timeout: 10000 });

  // Navigate back to the channel
  await helpers.navigateBack(zodPage);

  // Wait a bit longer for the content to sync and be visible in the gallery grid view
  await zodPage.waitForTimeout(2000);

  // Verify the edited content is visible in the gallery grid view
  await expect(
    zodPage
      .getByTestId('GalleryPostContentPreview')
      .getByText(editedContentFromDetailView)
  ).toBeVisible({ timeout: 10000 });

  // Test editing via long-press menu (using the content that was edited from detail view)
  await helpers.longPressMessage(zodPage, editedContentFromDetailView);
  await zodPage.getByText('Edit post').click();
  await expect(
    zodPage.locator('iframe').contentFrame().getByRole('paragraph')
  ).toBeVisible();
  await zodPage.locator('iframe').contentFrame().getByRole('paragraph').click();
  await zodPage
    .locator('iframe')
    .contentFrame()
    .locator('div')
    .nth(2)
    .fill('Edited via long-press');
  await zodPage.getByTestId('BigInputPostButton').click();
  await expect(
    zodPage
      .getByTestId('GalleryPostContentPreview')
      .getByText('Edited via long-press')
  ).toBeVisible();

  // Navigate back to the channel
  await expect(
    zodPage
      .getByTestId('GalleryPostContentPreview')
      .getByText('Edited via long-press')
  ).toBeVisible();

  // Navigate to the group as ~ten
  await expect(tenPage.getByTestId('HomeSidebarHeader')).toBeVisible();

  // Accept the group invitation
  await helpers.acceptGroupInvite(tenPage, groupName);

  // Navigate to the gallery channel
  await tenPage.getByTestId('ChannelListItem-Test Gallery').click();

  // Hide the post as ~ten
  await helpers.longPressMessage(tenPage, 'Edited via long-press');
  await tenPage.getByText('Hide post').click();
  await expect(
    tenPage
      .getByTestId('GalleryPostContentPreview')
      .getByText('Edited via long-press')
  ).not.toBeVisible();
  await expect(
    tenPage.getByText('You have hidden or reported this post').first()
  ).toBeVisible();

  // Show the post as ~ten
  await helpers.longPressMessage(
    tenPage,
    'You have hidden or reported this post'
  );
  await tenPage.getByText('Show post').click();
  await expect(
    tenPage
      .getByTestId('GalleryPostContentPreview')
      .getByText('Edited via long-press')
  ).toBeVisible();

  // Add a comment from ~ten so ~zod gets an unread + a comment to Reply to
  await tenPage.getByTestId('Post').first().click();
  await expect(
    tenPage.getByTestId('GalleryPostContent').getByText('Edited via long-press')
  ).toBeVisible({ timeout: 10000 });
  await helpers.sendMessage(tenPage, 'Comment from ten');
  await helpers.navigateBack(tenPage);

  // ~zod (still on the gallery grid) should see the unread dot once ~ten's
  // comment syncs across
  await expect(zodPage.getByTestId('GalleryPostUnreadDot')).toBeVisible({
    timeout: 15000,
  });

  // ~zod opens the post and uses the new Reply action on ~ten's comment
  await zodPage.getByTestId('Post').first().click();
  await expect(
    zodPage.getByTestId('GalleryPostContent').getByText('Edited via long-press')
  ).toBeVisible({ timeout: 10000 });
  await expect(
    zodPage.getByText('Comment from ten', { exact: true })
  ).toBeVisible({ timeout: 10000 });

  await helpers.longPressMessage(zodPage, 'Comment from ten');
  await zodPage.getByText('Reply', { exact: true }).click();

  // replyToComment prefills a mention of the comment author
  await expect(zodPage.getByTestId('SelectedMention-~ten')).toBeVisible({
    timeout: 5000,
  });

  // Send the prefilled reply directly — using helpers.sendMessage here would
  // clear the prefilled mention via page.fill().
  await zodPage.getByTestId('MessageInputSendButton').click();
  await expect(zodPage.getByTestId('SelectedMention-~ten')).not.toBeVisible({
    timeout: 5000,
  });

  // Back to the gallery grid for the report/delete flow below
  await helpers.navigateBack(zodPage);
  await expect(
    zodPage
      .getByTestId('GalleryPostContentPreview')
      .getByText('Edited via long-press')
  ).toBeVisible();

  // Report the post as ~zod
  await helpers.longPressMessage(zodPage, 'Edited via long-press');
  await zodPage.getByText('Report post').click();
  await expect(
    zodPage
      .getByTestId('GalleryPostContentPreview')
      .getByText('Edited via long-press')
  ).not.toBeVisible();
  await expect(
    zodPage.getByText('You have hidden or reported this post').first()
  ).toBeVisible();

  // Delete the post
  await helpers.deletePost(zodPage, 'You have hidden or reported this post');
  await expect(
    zodPage.getByText('You have hidden or reported this post').first()
  ).not.toBeVisible();
});
