import { expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('should customize group name, icon, and description', async ({
  zodPage,
}) => {
  const page = zodPage;

  // Assert that we're on the Home page
  await expect(page.getByTestId('HomeSidebarHeader')).toBeVisible();

  // Create a new group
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

  // Verify we're in the blank channel state (Welcome to your group! message)
  await expect(page.getByText('Welcome to your workspace!')).toBeVisible();

  // Open the Customize group screen from the blank channel
  await helpers.openGroupCustomization(page);

  // Verify we're on the group customization screen
  await expect(page.getByText('Edit workspace info')).toBeVisible();

  // Change the group name
  await helpers.changeGroupName(page, 'My Group');

  // Navigate back and verify name change on Home screen
  await helpers.navigateBack(page);
  if (await page.getByTestId('HomeSidebarHeader').isVisible()) {
    await expect(page.getByText('My Group')).toBeVisible();
    await page.getByText('My Group').click();
  }

  // Change the group icon/picture if storage is configured
  // Check if storage is configured by looking for environment variables
  const isStorageConfigured =
    process.env.E2E_S3_ENDPOINT &&
    process.env.E2E_S3_ACCESS_KEY_ID &&
    process.env.E2E_S3_SECRET_ACCESS_KEY &&
    process.env.E2E_S3_BUCKET_NAME;

  if (isStorageConfigured) {
    await helpers.openGroupCustomization(page);
    // Test image upload functionality
    await helpers.changeGroupIcon(page); // This will test the upload interface

    // Wait deterministically for the upload to complete: the icon's src
    // switches from a local/file URI to the S3 remoteUri once
    // attachment.uploadState.status === 'success'. The testID lives on the
    // icon's button, so poll the image inside it (the camera badge beside
    // it is not an img).
    await expect(
      page.getByTestId('ImageInputPreview').locator('img').first()
    ).toHaveAttribute('src', /^https?:\/\//, { timeout: 45000 });

    // press the save button
    await page.getByText('Save').click();

    // Verify the group icon was uploaded to S3 (not base64)

    // navigate to group settings
    await helpers.openGroupSettings(page);

    // Wait for the group icon to be visible
    const groupIcon = page.getByTestId('GroupIcon').first().getByRole('img');
    await expect(groupIcon).toBeVisible({ timeout: 10000 });

    // Poll for the src to be an HTTP(S) URL (likely from S3), not base64
    await expect(groupIcon).toHaveAttribute('src', /^https?:\/\//, {
      timeout: 15000,
    });

    const iconSrc = await groupIcon.getAttribute('src');
    expect(iconSrc).not.toMatch(/^data:image\/(png|jpeg|jpg|gif|webp);base64,/);

    console.log('✅ Group icon uploaded to S3 successfully:', iconSrc);
    await helpers.navigateBack(page);
  } else {
    console.log('Skipping image upload test - S3 storage not configured');
  }

  // Open group settings to edit the description
  await helpers.openGroupSettings(page);

  await page
    .locator(
      '[data-testid="ChatDetailsHeader"] [data-testid="DetailsEditButton"]'
    )
    .click();

  // A long description shares the channel header with the workspace name.
  const description = 'This is a test group. '.repeat(12).trim();
  await helpers.changeGroupDescription(page, description);

  // Navigate back to verify the changes
  await helpers.navigateBack(page);

  const header = page.getByTestId('ChannelHeaderTitle');
  const title = header.getByTestId('ScreenHeaderTitle');
  const subtitle = header.getByTestId('ScreenHeaderSubtitle');
  await expect(subtitle).toHaveText(description);
  await expect(title).toBeVisible();
  await expect(subtitle).toBeVisible();
  const titleBox = (await title.boundingBox())!;
  const subtitleBox = (await subtitle.boundingBox())!;
  expect(titleBox.x + titleBox.width).toBeLessThan(subtitleBox.x);

  // Optionally verify the description was saved by opening customization again
  await helpers.openGroupSettings(page);
  await page
    .locator(
      '[data-testid="ChatDetailsHeader"] [data-testid="DetailsEditButton"]'
    )
    .click();
  const descriptionField = page.getByTestId('GroupDescriptionInput');
  if (await descriptionField.isVisible()) {
    await expect(descriptionField).toHaveValue(description);
  }
  await page.getByText('Save').click();
});
