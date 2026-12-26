import { Page, expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

async function previewByCode(page: Page, code: string) {
  await page.getByTestId('CreateChatSheetTrigger').click();
  await page
    .getByText('Join a workspace with a code (reference)', { exact: true })
    .click();
  await page.getByPlaceholder('Enter workspace code').fill(code);
  await page.getByText('Go', { exact: true }).click();
}

// invite links resolve through the ~mug invite provider, which only the
// optional-ship runs start; invite-service.spec.ts covers that token path
test('should preview a workspace from a pasted flag or group reference, after one it cannot join', async ({
  zodSetup,
  tenSetup,
}) => {
  const zodPage = zodSetup.page;
  const tenPage = tenSetup.page;

  await helpers.createGroup(zodPage);
  const groupId = helpers.groupIdFromUrl(zodPage);
  await helpers.openGroupSettings(zodPage);
  await helpers.setGroupPrivacy(zodPage, 'public');

  await expect(tenPage.getByTestId('HomeSidebarHeader')).toBeVisible();
  const joinButton = tenPage.getByTestId('ActionButton-Join workspace');

  await previewByCode(tenPage, groupId);
  await expect(joinButton).toBeVisible({ timeout: 15000 });
  await tenPage.keyboard.press('Escape');
  await expect(joinButton).not.toBeVisible();

  // a host refuses a preview of a workspace it doesn't have as it does a
  // secret one; the field stays up so the code can be corrected
  const ship = groupId.split('/')[0];
  const refused = tenPage.getByText(
    'You need an invite to join this workspace'
  );
  await previewByCode(tenPage, `${ship}/no-such-workspace`);
  await expect(refused).toBeVisible({ timeout: 15000 });
  await tenPage
    .getByPlaceholder('Enter workspace code')
    .fill(`  /1/group/${groupId}  `);
  await expect(refused).not.toBeVisible();
  await tenPage.getByText('Go', { exact: true }).click();
  await expect(joinButton).toBeVisible({ timeout: 15000 });
  await tenPage.keyboard.press('Escape');
});
