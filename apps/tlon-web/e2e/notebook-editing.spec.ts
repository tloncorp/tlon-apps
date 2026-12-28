import { expect, type Route } from '@playwright/test';
import type { PostEssay } from '@tloncorp/api/urbit';
import path from 'node:path';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('should edit a notebook post', async ({ zodSetup, tenSetup }) => {
  const zodPage = zodSetup.page;
  const tenPage = tenSetup.page;

  // Assert that we're on the Home page
  await expect(zodPage.getByText('Home')).toBeVisible();

  // Create a new group
  await helpers.createGroup(zodPage);
  const groupName = '~ten, ~zod';

  // Invite ~ten to the group
  await helpers.inviteMembersToGroup(zodPage, ['ten']);

  // Navigate back to Home and navigate to group using stable testID
  await helpers.navigateBack(zodPage);
  await helpers.navigateToGroupByTestId(zodPage, {
    expectedDisplayName: groupName,
  });

  // Create a new notebook channel
  await helpers.openGroupSettings(zodPage);
  await expect(zodPage.getByTestId('GroupChannels')).toBeVisible({
    timeout: 10000,
  });
  await zodPage.getByTestId('GroupChannels').click();
  await helpers.createDiaryChannel(zodPage, 'Test Notebook');

  // Wait for channel to be created and navigate to it
  await expect(
    zodPage.getByTestId('ChannelListItem-Test Notebook')
  ).toBeVisible({ timeout: 15000 });

  // if "Join" is visible, wait until it's not.
  const joinButton = zodPage
    .getByTestId('ChannelListItem-Test Notebook')
    .getByText('Join');

  if (await joinButton.isVisible()) {
    await joinButton.waitFor({ state: 'hidden', timeout: 10000 });
  }

  await zodPage.getByTestId('ChannelListItem-Test Notebook').click();

  // Seed an already published image on the creating poke. Editing the post
  // must work even when the author has no upload provider configured.
  const header = 'https://images.example.test/header.jpg';
  for (const page of [zodPage, tenPage]) {
    await page.route(header, (route) =>
      route.fulfill({
        path: path.join(__dirname, 'assets', 'test-group-icon.jpg'),
      })
    );
  }
  const seedHeader = async (route: Route) => {
    const request = route.request();
    if (
      request.method() !== 'PUT' ||
      !request.postData()?.includes('New notebook post')
    ) {
      return route.continue();
    }
    const events = request.postDataJSON();
    for (const { json } of events) {
      const post: PostEssay | undefined = json?.channel?.action?.post?.add;
      if (post?.meta?.title === 'New notebook post') post.meta.image = header;
    }
    await route.continue({ postData: JSON.stringify(events) });
  };
  await zodPage.route('**/~/channel/**', seedHeader);

  await helpers.createNotebookPost(
    zodPage,
    'New notebook post',
    'Some text...'
  );

  await zodPage.unroute('**/~/channel/**', seedHeader);

  // Wait for the notebook post to appear - it might show content as title
  // Due to a possible UI bug, the title might not save correctly
  const postText = await zodPage
    .getByText('New notebook post')
    .isVisible({ timeout: 5000 })
    .then(() => 'New notebook post')
    .catch(async () => {
      // If title isn't visible, check if content is being used as title
      const contentVisible = await zodPage
        .getByText('Some text...')
        .isVisible({ timeout: 2000 });
      if (contentVisible) {
        console.log(
          'WARNING: Notebook post title not saved, content is being displayed instead'
        );
        return 'Some text...';
      }
      throw new Error('Neither title nor content found for notebook post');
    });

  // Additional wait to ensure backend has synced the post data
  // This prevents 500 "hosed" errors when clicking immediately after creation
  console.log('Waiting for backend to sync post data...');
  await zodPage.waitForTimeout(2000);

  // Try multiple strategies to click on the notebook post
  // The post might be rendered as a card/container that needs to be clicked
  console.log(`Attempting to click on notebook post with text: ${postText}`);

  // Strategy 1: Try clicking the text element with force
  await zodPage.getByText(postText).first().click({ force: true });

  // Verify navigation and recover if needed
  await helpers.verifyNavigation(zodPage, 'Home', {
    timeout: 3000,
    fallbackAction: async () => {
      // Try to navigate back to the group and channel
      await zodPage.getByText(groupName).first().click();
      await expect(
        zodPage.getByTestId('ChannelListItem-Test Notebook')
      ).toBeVisible({ timeout: 5000 });
      await zodPage.getByTestId('ChannelListItem-Test Notebook').click();
      // Wait for channel to load and find the post
      await zodPage.waitForTimeout(2000); // Give channel time to load
      const postTextInChannel = await zodPage
        .getByText('New notebook post')
        .isVisible({ timeout: 3000 })
        .then(() => 'New notebook post')
        .catch(() => 'Some text...');
      await expect(zodPage.getByText(postTextInChannel)).toBeVisible({
        timeout: 5000,
      });
      // Try clicking the post again with force
      await zodPage.getByText(postTextInChannel).first().click({ force: true });
    },
  });

  // Now verify we're in the post detail view
  await expect(zodPage.getByText('No replies yet')).toBeVisible({
    timeout: 10000,
  });
  await expect(
    zodPage.getByTestId('NotebookPostContent').getByText('Some text...')
  ).toBeVisible({ timeout: 5000 });
  await expect(zodPage.getByTestId('MessageInput')).toBeVisible({
    timeout: 5000,
  });

  // Edit the post - handle potential DOM detachment with retry logic (use .last() to get the one in main content, not sidebar)
  await helpers.retryInteraction(
    async () => {
      const editButton = zodPage.getByTestId('ChannelHeaderEditButton').last();
      await expect(editButton).toBeVisible({ timeout: 5000 });
      await expect(editButton).toBeAttached({ timeout: 3000 });
      await editButton.click();
    },
    { description: 'Edit button click', maxAttempts: 3 }
  );

  // Wait for edit interface to be fully stable before interacting
  // Wait for edit mode UI elements to appear
  await expect(
    zodPage
      .getByRole('textbox', { name: 'New Title' })
      .or(zodPage.locator('input[type="text"]').first())
  ).toBeVisible({ timeout: 5000 });

  await expect(zodPage.getByText('Edit header image')).toBeVisible();

  // Verify we're still in the correct context (not navigated to Home)
  const homeVisible = await zodPage
    .getByText('Home')
    .isVisible({ timeout: 1000 })
    .catch(() => false);
  if (homeVisible) {
    throw new Error(
      'Edit button click caused navigation back to Home screen - edit mode did not activate'
    );
  }

  // Look for title input with more flexible selectors
  let titleInput = zodPage.getByRole('textbox', { name: 'New Title' });

  // If the specific selector doesn't work, try alternatives
  try {
    await expect(titleInput).toBeVisible({ timeout: 5000 });
  } catch (error) {
    // Try alternative selectors for the title input
    titleInput = zodPage.locator('input[type="text"]').first();
    if (!(await titleInput.isVisible())) {
      titleInput = zodPage.getByRole('textbox').first();
    }
    await expect(titleInput).toBeVisible({ timeout: 5000 });
  }

  await expect(titleInput).toBeAttached({ timeout: 5000 });

  // Ensure element is stable and not being re-rendered
  await titleInput.waitFor({ state: 'visible', timeout: 5000 });

  // Wait for title input to be ready for interaction
  await expect(titleInput).toBeEnabled({ timeout: 2000 });

  // Use retry logic for filling the title
  await helpers.retryInteraction(
    async () => {
      await titleInput.fill('Edited title');
      // Verify the fill was successful
      await expect(titleInput).toHaveValue('Edited title');
    },
    { description: 'Fill title input', maxAttempts: 3, delayMs: 500 }
  );

  // Wait for iframe content to be ready
  await zodPage.locator('iframe').waitFor({ state: 'attached' });
  const contentFrame = zodPage.locator('iframe').contentFrame();
  if (!contentFrame) {
    throw new Error('Iframe content frame not available');
  }

  // Wait for editor to be initialized with placeholder text (with ellipsis)
  await expect(contentFrame.getByRole('paragraph')).toBeVisible({
    timeout: 5000,
  });

  // Click in the editor area to focus
  await contentFrame.getByRole('paragraph').click();

  const editorParagraph = contentFrame.getByRole('paragraph');
  await expect(editorParagraph).toBeVisible({ timeout: 3000 });

  await editorParagraph.fill('Edited text...');

  await zodPage.getByTestId('BigInputPostButton').click();
  await expect(
    zodPage
      .getByTestId('NotebookPostHeaderDetailView')
      .getByText('Edited title')
  ).toBeVisible();
  await expect(
    zodPage.getByTestId('NotebookPostContent').getByText('Edited text...')
  ).toBeVisible();

  await expect(zodPage.getByTestId('MessageInput')).toBeVisible();
  await expect(zodPage.getByLabel('Remove attachment')).toHaveCount(0);

  // Navigate to the group as ~ten
  await expect(tenPage.getByText('Home')).toBeVisible();

  // Accept the group invitation using the helper
  await helpers.acceptGroupInvite(tenPage, groupName);

  // Navigate to the notebook channel
  await expect(
    tenPage.getByTestId('ChannelListItem-Test Notebook')
  ).toBeVisible({ timeout: 15000 });
  await tenPage.getByTestId('ChannelListItem-Test Notebook').click();

  // Verify ~ten can see the edited post
  await expect(tenPage.getByText('Edited title')).toBeVisible({
    timeout: 10000,
  });
  await expect(
    tenPage
      .getByTestId('NotebookPostContentSummary')
      .getByText('Edited text...')
  ).toBeVisible({ timeout: 5000 });
  await expect(tenPage.locator(`img[src="${header}"]`).first()).toBeAttached();
});
