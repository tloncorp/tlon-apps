import { type Page, expect } from '@playwright/test';

import * as helpers from './helpers';
import shipManifest from './shipManifest.json';
import { test } from './test-fixtures';

const INCLUDE_OPTIONAL_SHIPS = process.env.INCLUDE_OPTIONAL_SHIPS === 'true';

test.use({ permissions: ['clipboard-write', 'clipboard-read'] });

async function copyInviteToken(page: Page) {
  const link = page.getByText(/^(join|invite)\.tlon\.io\/\S+$/);
  await expect(link).toBeVisible({ timeout: 15000 });
  const url = `https://${await link.innerText()}`;
  await page.getByText('Copy', { exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe(url);
  return url.split('/').pop();
}

test('should generate an invite link and be able to redeem group/personal invites', async ({
  zodSetup,
  tenSetup,
}) => {
  test.skip(
    !INCLUDE_OPTIONAL_SHIPS,
    'Test requires ~mug ship (set INCLUDE_OPTIONAL_SHIPS=true)'
  );

  const zodPage = zodSetup.page;
  const tenPage = tenSetup.page;

  // Step 1: ~zod creates a group and makes various changes
  await helpers.cleanupExistingGroup(zodPage, 'Invite Test');

  // Create a new group, get it's ID, give it a name
  await helpers.createGroup(zodPage);
  await helpers.navigateBack(zodPage);
  if (await zodPage.getByTestId('HomeSidebarHeader').isVisible()) {
    await expect(
      zodPage.getByTestId('GroupListItem-Untitled workspace-unpinned')
    ).toBeVisible();
    await zodPage
      .getByTestId('GroupListItem-Untitled workspace-unpinned')
      .click();
    await expect(
      zodPage.getByTestId('GroupChannelsHeaderTrigger')
    ).toBeVisible();
  }

  await helpers.openGroupCustomization(zodPage);
  await helpers.changeGroupName(zodPage, 'Invite Test');

  await helpers.openGroupSettings(zodPage);
  await helpers.setGroupPrivacy(zodPage, 'public');

  await helpers.openInvitePeople(zodPage);

  const token = await copyInviteToken(zodPage);
  await zodPage.keyboard.press('Escape');
  await expect(zodPage.getByText('Select people to invite')).toBeHidden();

  await zodPage.getByTestId('PersonalInviteNavIcon').click();
  const zodPersonalInviteToken = await copyInviteToken(zodPage);
  expect(zodPersonalInviteToken).not.toEqual(token);
  await zodPage.keyboard.press('Escape');

  // Confirm you receive an group invite after clicking a group invite link
  const tenInviteUrl = `${shipManifest['~ten'].webUrl}/apps/groups/Home?inviteToken=${token}`;
  await tenPage.goto(tenInviteUrl);
  await expect(tenPage.getByText('Accept invite')).toBeVisible({
    timeout: 15000,
  });

  // Confirm you open the contact profile after clicking a user invite link
  const tenUserInviteUrl = `${shipManifest['~ten'].webUrl}/apps/groups/Home?inviteToken=${zodPersonalInviteToken}`;
  await tenPage.goto(tenUserInviteUrl);
  const addContactButton = tenPage
    .getByTestId('UserProfileScreen')
    .getByTestId('ProfileAddContactButton');
  await expect(addContactButton).toHaveText('Added', { timeout: 15000 });

  // Clean up: Remove ~zod from ~ten's contacts to prevent test pollution
  await tenPage.getByTestId('ProfileMoreButton').click();
  await tenPage.getByText('Remove contact', { exact: true }).click();
  await expect(addContactButton).toHaveText('Add');
});
