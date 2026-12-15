import { expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('should allow users to edit their own profile', async ({ zodSetup }) => {
  const zodPage = zodSetup.page;

  // Navigate to own profile
  await zodPage.getByTestId('AvatarNavIcon').click();
  await expect(zodPage.getByText('Contacts')).toBeVisible();
  await zodPage.getByText('You', { exact: true }).click();
  await expect(zodPage.getByTestId('UserProfileScreen')).toBeVisible();

  // Edit profile
  await zodPage.getByTestId('ContactEditButton').click();
  await expect(zodPage.getByText('Edit Profile')).toBeVisible();

  // Update nickname
  await zodPage.getByTestId('ProfileNicknameInput').click();
  await zodPage
    .getByTestId('ProfileNicknameInput')
    .fill('Zod Testing nickname');

  // Update status
  await zodPage.getByTestId('ProfileStatusInput').click();
  await zodPage.getByTestId('ProfileStatusInput').fill('Zod Testing status');

  // Update bio
  await zodPage.getByTestId('ProfileBioInput').click();
  await zodPage.getByTestId('ProfileBioInput').fill('Zod Testing bio');

  // Try to add a group (but close since we don't have any groups in test)
  await zodPage.getByText('Add a workspace').click();
  await zodPage.getByTestId('CloseFavoriteGroupSelectorSheet').click();

  await zodPage.getByTestId('ProfileSaveButton').click();
  await expect(
    zodPage.getByTestId('UserProfileScreen').getByText('Zod Testing bio')
  ).toBeVisible();
  await zodPage.reload();

  // Verify the changes survive a reload.
  await zodPage.getByTestId('AvatarNavIcon').click();
  await expect(zodPage.getByText('Zod Testing nickname').first()).toBeVisible();
  await expect(zodPage.getByText('Zod Testing status').first()).toBeVisible();
  await expect(zodPage.getByText('Zod Testing bio')).toBeVisible();

  // Clean up own profile
  await helpers.cleanupOwnProfile(zodPage);
  await zodPage.waitForTimeout(3000);
});
