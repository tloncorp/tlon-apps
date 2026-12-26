import { expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('should create, verify, and delete a group', async ({ zodPage }) => {
  const page = zodPage;

  // Assert that we're on the Home page
  await expect(page.getByTestId('HomeSidebarHeader')).toBeVisible();

  // Create a new group (this handles the entire creation flow)
  await helpers.createGroup(page);

  // Navigate back to Home and verify group creation
  await helpers.navigateBack(page);
  if (await page.getByTestId('HomeSidebarHeader').isVisible()) {
    await expect(
      page.getByTestId('GroupListItem-Untitled workspace-unpinned')
    ).toBeVisible();
    await page.getByTestId('GroupListItem-Untitled workspace-unpinned').click();
    await expect(page.getByTestId('GroupChannelsHeaderTrigger')).toBeVisible();
  }

  // Open the overflow menu and access group settings
  await helpers.openGroupSettings(page);

  // Verify the group's member count under its name
  await expect(page.getByTestId('GroupMembersCard')).toContainText('1 member');

  // Assert we're in group settings
  await expect(page.getByText('Workspace info')).toBeVisible();

  // Delete the group (this handles the entire deletion flow)
  await helpers.deleteGroup(page);

  // Verify we're back at Home and group is deleted
  await expect(page.getByTestId('HomeSidebarHeader')).toBeVisible();
  await expect(page.getByText('Untitled workspace')).not.toBeVisible();
});
