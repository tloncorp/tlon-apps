import { expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('should handle group pinning/unpinning and forwarding', async ({
  zodPage,
}) => {
  const page = zodPage;

  await expect(page.getByTestId('HomeSidebarHeader')).toBeVisible();

  // Create a new group
  await helpers.createGroup(page);

  // Handle welcome message if present
  if (await page.getByText('Untitled workspace').first().isVisible()) {
    await expect(page.getByText('Welcome to your workspace!')).toBeVisible();
  }

  // Navigate back to Home and verify group creation
  await helpers.navigateBack(page);
  if (await page.getByTestId('HomeSidebarHeader').isVisible()) {
    await expect(
      page.getByTestId('GroupListItem-Untitled workspace-unpinned')
    ).toBeVisible();
    await page.getByTestId('GroupListItem-Untitled workspace-unpinned').click();
    await expect(page.getByTestId('GroupChannelsHeaderTrigger')).toBeVisible();
  }

  // Open group settings
  await helpers.openGroupSettings(page);
  await expect(page.getByText('Workspace info')).toBeVisible();

  // Test pin functionality
  const pinStatus = await helpers.toggleChatPin(page);

  // Navigate back to check pinned status
  if (pinStatus) {
    await helpers.navigateToHomeAndVerifyGroup(page, pinStatus);
  }

  // Return to group settings and toggle pin again
  await page
    .getByTestId(`GroupListItem-Untitled workspace-${pinStatus}`)
    .click();
  await helpers.openGroupSettings(page);
  const unpinStatus = await helpers.toggleChatPin(page);

  // Navigate back to check unpinned status
  if (unpinStatus) {
    await helpers.navigateToHomeAndVerifyGroup(page, unpinStatus);
  }

  // Return to group settings for forwarding test
  await page
    .getByTestId(`GroupListItem-Untitled workspace-${unpinStatus}`)
    .click();
  await helpers.openGroupSettings(page);
  await expect(page.getByText('Workspace info')).toBeVisible();

  // Test forwarding group reference
  await helpers.forwardGroupReference(page, 'General');
});
